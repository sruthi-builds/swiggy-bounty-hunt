import React, { createContext, useContext, useEffect, useState, useCallback, useRef } from 'react';
import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut as firebaseSignOut,
  updateProfile,
} from 'firebase/auth';
import { doc, onSnapshot, writeBatch } from 'firebase/firestore';
import { auth, db, isFirebaseConfigured } from '../config/firebase';

function isVerifiedCampusEmail(email: string | null | undefined, emailVerified: boolean): boolean {
  if (!email || !emailVerified) return false;
  return email.endsWith('@snuchennai.edu.in') || email.endsWith('@snu.edu.in');
}

function buildPublicProfile(profile: UserProfile) {
  return {
    uid: profile.uid,
    campusId: profile.campusId,
    displayName: profile.displayName,
    hostelBlock: profile.hostelBlock,
    verifiedStatus: profile.verifiedStatus,
    ratingAvg: profile.ratingAvg,
    ratingCount: profile.ratingCount,
    reliabilityScore: profile.reliabilityScore,
    completedAsCollector: profile.completedAsCollector,
    updatedAt: profile.updatedAt,
  };
}
import { DEMO_USERS } from '../scripts/seedDemoData';
import { ActiveMode, UserProfile } from '../types';
import { updateActiveMode } from '../services/dataService';
import { subscribeDemoState, updateDemoState } from '../services/demoStore';

const DEMO_SESSION_KEY = 'swiggy_bounty_hunt_demo_uid';

function deriveDisplayName(fbName: string | null | undefined, email: string | null | undefined): string {
  const clean = (fbName ?? '').trim();
  if (clean && clean !== 'SNUC Student') return clean;
  const local = ((email ?? '').split('@')[0] ?? '')
    .replace(/\d+/g, ' ')
    .replace(/[._-]+/g, ' ')
    .trim();
  if (!local) return 'SNUC Student';
  return local
    .split(/\s+/)
    .map((p) => p.charAt(0).toUpperCase() + p.slice(1).toLowerCase())
    .join(' ');
}

interface AuthContextValue {
  user: UserProfile | null;
  loading: boolean;
  isDemoMode: boolean;
  needsProfileCompletion: boolean;
  signInEmail: (email: string, password: string) => Promise<void>;
  signUpEmail: (params: {
    email: string;
    password: string;
    displayName: string;
    studentId: string;
    hostelBlock: string;
    campusId: string;
  }) => Promise<void>;
  signInGoogle: () => Promise<void>;
  completeStudentProfile: (params: {
    displayName: string;
    studentId: string;
    hostelBlock: string;
  }) => Promise<void>;
  switchDemoPersona: (uid: string) => void;
  switchMode: (mode: ActiveMode) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const signingUpRef = useRef(false);
  const [demoUid, setDemoUid] = useState<string>(() => {
    try {
      return window.localStorage.getItem(DEMO_SESSION_KEY) ?? DEMO_USERS.student;
    } catch {
      return DEMO_USERS.student;
    }
  });

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) {
      const unsub = subscribeDemoState((state) => {
        if (!demoUid) {
          setUser(null);
        } else {
          setUser(state.users[demoUid] ?? state.users[DEMO_USERS.student] ?? null);
        }
        setLoading(false);
      });
      return unsub;
    }

    let profileUnsub: (() => void) | null = null;
    const authUnsub = onAuthStateChanged(auth, async (fbUser) => {
      if (profileUnsub) {
        profileUnsub();
        profileUnsub = null;
      }
      if (!fbUser) {
        setUser(null);
        setLoading(false);
        return;
      }
      const userRef = doc(db!, 'users', fbUser.uid);
      profileUnsub = onSnapshot(
        userRef,
        async (snap) => {
          if (snap.exists()) {
            setUser(snap.data() as UserProfile);
            setLoading(false);
          } else if (signingUpRef.current) {
            // Email/password signUpEmail is actively writing the full profile + verificationRequest
            return;
          } else {
            const now = new Date().toISOString();
            const isVerifiedCampus = isVerifiedCampusEmail(fbUser.email, fbUser.emailVerified);
            const newProfile: UserProfile = {
              uid: fbUser.uid,
              email: fbUser.email ?? '',
              displayName: deriveDisplayName(fbUser.displayName, fbUser.email),
              ...(fbUser.photoURL ? { photoURL: fbUser.photoURL } : {}),
              campusId: 'snuc',
              studentId: 'PENDING-ID',
              hostelBlock: 'Hostel Block B',
              phone: '',
              role: 'student',
              activeMode: 'customer',
              verifiedStatus: isVerifiedCampus ? 'verified' : 'pending',
              ratingAvg: 0,
              ratingCount: 0,
              reliabilityScore: 100,
              totalOrders: 0,
              completedAsCollector: 0,
              completedAsCustomer: 0,
              createdAt: now,
              updatedAt: now,
            };
            const batch = writeBatch(db!);
            batch.set(userRef, newProfile);
            batch.set(doc(db!, 'users_public', fbUser.uid), buildPublicProfile(newProfile));
            if (newProfile.verifiedStatus === 'pending') {
              batch.set(doc(db!, 'verificationRequests', `vr-${fbUser.uid}`), {
                id: `vr-${fbUser.uid}`,
                uid: fbUser.uid,
                campusId: newProfile.campusId,
                studentName: newProfile.displayName,
                email: newProfile.email,
                studentId: newProfile.studentId,
                hostelBlock: newProfile.hostelBlock,
                idCardNote: 'Created on first sign-in — awaiting admin review.',
                status: 'pending',
                createdAt: now,
              });
            }
            await batch.commit();
            setUser(newProfile);
            setLoading(false);
          }
        },
        (err) => {
          console.warn('User profile listener error:', err.message);
          setLoading(false);
        },
      );
    });

    return () => {
      authUnsub();
      if (profileUnsub) profileUnsub();
    };
  }, [demoUid]);

  const signInEmail = useCallback(async (email: string, password: string) => {
    if (!isFirebaseConfigured || !auth) {
      setDemoUid(DEMO_USERS.student);
      window.localStorage.setItem(DEMO_SESSION_KEY, DEMO_USERS.student);
      return;
    }
    await signInWithEmailAndPassword(auth, email, password);
  }, []);

  const signUpEmail = useCallback(
    async (params: {
      email: string;
      password: string;
      displayName: string;
      studentId: string;
      hostelBlock: string;
      campusId: string;
    }) => {
      const now = new Date().toISOString();
      if (!isFirebaseConfigured || !auth || !db) {
        const uid = `demo-${Date.now()}`;
        const profile: UserProfile = {
          uid,
          email: params.email,
          displayName: params.displayName,
          campusId: params.campusId,
          studentId: params.studentId,
          hostelBlock: params.hostelBlock,
          phone: '',
          role: 'student',
          activeMode: 'customer',
          verifiedStatus: params.email.endsWith('@snuchennai.edu.in') ? 'verified' : 'pending',
          ratingAvg: 5.0,
          ratingCount: 0,
          reliabilityScore: 100,
          totalOrders: 0,
          completedAsCollector: 0,
          completedAsCustomer: 0,
          createdAt: now,
          updatedAt: now,
        };
        updateDemoState((d) => {
          d.users[uid] = profile;
          if (profile.verifiedStatus === 'pending') {
            d.verificationRequests.unshift({
              id: `vr-${Date.now()}`,
              uid,
              campusId: params.campusId,
              studentName: params.displayName,
              email: params.email,
              studentId: params.studentId,
              hostelBlock: params.hostelBlock,
              idCardNote: 'Submitted during sign-up onboarding.',
              status: 'pending',
              createdAt: now,
            });
          }
        });
        setDemoUid(uid);
        window.localStorage.setItem(DEMO_SESSION_KEY, uid);
        return;
      }

      signingUpRef.current = true;
      try {
        const cred = await createUserWithEmailAndPassword(auth, params.email, params.password);
        await updateProfile(cred.user, { displayName: params.displayName });
        // Never auto-verify email/password accounts before email_verified == true
        const profile: UserProfile = {
          uid: cred.user.uid,
          email: params.email,
          displayName: params.displayName,
          campusId: params.campusId,
          studentId: params.studentId,
          hostelBlock: params.hostelBlock,
          phone: '',
          role: 'student',
          activeMode: 'customer',
          verifiedStatus: 'pending',
          ratingAvg: 0,
          ratingCount: 0,
          reliabilityScore: 100,
          totalOrders: 0,
          completedAsCollector: 0,
          completedAsCustomer: 0,
          createdAt: now,
          updatedAt: now,
        };
        const batch = writeBatch(db);
        batch.set(doc(db, 'users', cred.user.uid), profile);
        batch.set(doc(db, 'users_public', cred.user.uid), buildPublicProfile(profile));
        batch.set(doc(db, 'verificationRequests', `vr-${cred.user.uid}`), {
          id: `vr-${cred.user.uid}`,
          uid: cred.user.uid,
          campusId: params.campusId,
          studentName: params.displayName,
          email: params.email,
          studentId: params.studentId,
          hostelBlock: params.hostelBlock,
          idCardNote: 'Submitted during sign-up onboarding.',
          status: 'pending',
          createdAt: now,
        });
        await batch.commit();
        setUser(profile);
        setLoading(false);
      } finally {
        signingUpRef.current = false;
      }
    },
    [],
  );

  const signInGoogle = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setDemoUid(DEMO_USERS.student);
      window.localStorage.setItem(DEMO_SESSION_KEY, DEMO_USERS.student);
      return;
    }
    const provider = new GoogleAuthProvider();
    await signInWithPopup(auth, provider);
  }, []);

  const completeStudentProfile = useCallback(
    async (params: { displayName: string; studentId: string; hostelBlock: string }) => {
      if (!user) return;
      const now = new Date().toISOString();
      const updatedDisplayName = params.displayName.trim();
      const updatedHostel = params.hostelBlock;
      const shouldSetStudentId = user.studentId === 'PENDING-ID' && params.studentId.trim() !== 'PENDING-ID';
      const updatedStudentId = shouldSetStudentId ? params.studentId.trim().toUpperCase() : user.studentId;

      if (!isFirebaseConfigured || !db) {
        updateDemoState((d) => {
          if (d.users[user.uid]) {
            d.users[user.uid].displayName = updatedDisplayName;
            d.users[user.uid].studentId = updatedStudentId;
            d.users[user.uid].hostelBlock = updatedHostel;
            d.users[user.uid].updatedAt = now;
          }
        });
        return;
      }

      const batch = writeBatch(db);
      const userUpdates: Record<string, string> = {
        displayName: updatedDisplayName,
        hostelBlock: updatedHostel,
        updatedAt: now,
      };
      if (shouldSetStudentId) {
        userUpdates.studentId = updatedStudentId;
      }
      batch.update(doc(db, 'users', user.uid), userUpdates);
      batch.update(doc(db, 'users_public', user.uid), {
        displayName: updatedDisplayName,
        hostelBlock: updatedHostel,
        updatedAt: now,
      });
      await batch.commit();
      setUser((prev) =>
        prev
          ? {
              ...prev,
              displayName: updatedDisplayName,
              studentId: updatedStudentId,
              hostelBlock: updatedHostel,
              updatedAt: now,
            }
          : prev,
      );
    },
    [user],
  );

  const needsProfileCompletion = Boolean(
    isFirebaseConfigured &&
      user &&
      (user.studentId === 'PENDING-ID' || user.displayName === 'SNUC Student'),
  );

  const switchDemoPersona = useCallback((uid: string) => {
    setDemoUid(uid);
    window.localStorage.setItem(DEMO_SESSION_KEY, uid);
  }, []);

  const switchMode = useCallback(
    async (mode: ActiveMode) => {
      if (!user) return;
      setUser((prev) => (prev ? { ...prev, activeMode: mode } : prev));
      await updateActiveMode(user.uid, mode);
    },
    [user],
  );

  const signOut = useCallback(async () => {
    if (!isFirebaseConfigured || !auth) {
      setDemoUid('');
      window.localStorage.removeItem(DEMO_SESSION_KEY);
      setUser(null);
      return;
    }
    await firebaseSignOut(auth);
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isDemoMode: !isFirebaseConfigured,
        needsProfileCompletion,
        signInEmail,
        signUpEmail,
        signInGoogle,
        completeStudentProfile,
        switchDemoPersona,
        switchMode,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
