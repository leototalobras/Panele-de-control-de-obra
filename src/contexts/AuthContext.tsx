import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  BOOTSTRAP_ADMIN_EMAIL,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  clampStr,
  getPermissions,
  type MemberPublic,
  type RolePermissions,
  type UserRole,
} from '../types/workspace';

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  member: MemberPublic | null;
  permissions: RolePermissions;
  authError: string | null;
  signingIn: boolean;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [member, setMember] = useState<MemberPublic | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [signingIn, setSigningIn] = useState(false);

  useEffect(() => {
    let unsubscribeMember: (() => void) | null = null;
    let heartbeatTimer: number | null = null;

    const unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      if (unsubscribeMember) {
        unsubscribeMember();
        unsubscribeMember = null;
      }
      if (heartbeatTimer) {
        window.clearInterval(heartbeatTimer);
        heartbeatTimer = null;
      }

      setFirebaseUser(user);
      setAuthError(null);

      if (!user) {
        setMember(null);
        setAuthReady(true);
        return;
      }

      try {
        const memberRef = doc(db, 'members', user.uid);
        const privateRef = doc(db, 'members', user.uid, 'private', 'info');

        let snap;
        try {
          snap = await getDoc(memberRef);
        } catch (err) {
          handleFirestoreError(err, OperationType.GET, `members/${user.uid}`);
        }

        if (!snap.exists()) {
          const email = (user.email || '').trim();
          const isBootstrap = email.toLowerCase() === BOOTSTRAP_ADMIN_EMAIL.toLowerCase();

          let assignedRole: UserRole = isBootstrap ? 'admin' : 'lector';
          let assignedDept = isBootstrap ? 'DIRECCIÓN' : 'RELEVAMIENTO';
          let assignedStatus: 'active' | 'pending' = isBootstrap ? 'active' : 'pending';
          let matchedInviteId: string | null = null;

          if (!isBootstrap && email) {
            try {
              const invitesQ = query(
                collection(db, 'invites'),
                where('email', '==', email),
                limit(5)
              );
              const inviteSnap = await getDocs(invitesQ);
              const pendingDoc = inviteSnap.docs.find((d) => d.data().status === 'pending');
              if (pendingDoc) {
                const inv = pendingDoc.data();
                assignedRole = (inv.role as UserRole) || 'lector';
                assignedDept = clampStr(inv.department, 40) || 'RELEVAMIENTO';
                assignedStatus = 'active';
                matchedInviteId = pendingDoc.id;
              }
            } catch (err) {
              handleFirestoreError(err, OperationType.LIST, 'invites');
            }
          }

          const batch = writeBatch(db);
          const payload: Record<string, unknown> = {
            uid: user.uid,
            displayName: clampStr(user.displayName || email.split('@')[0] || 'Usuario', 80),
            role: assignedRole,
            department: assignedDept,
            status: assignedStatus,
            lastSeenAt: serverTimestamp(),
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          };
          if (user.photoURL) {
            payload.photoURL = clampStr(user.photoURL, 500);
          }
          if (matchedInviteId) {
            payload.inviteId = matchedInviteId;
          }

          batch.set(memberRef, payload);
          batch.set(privateRef, {
            uid: user.uid,
            email: clampStr(email, 160),
            updatedAt: serverTimestamp(),
          });

          if (matchedInviteId) {
            batch.update(doc(db, 'invites', matchedInviteId), {
              status: 'accepted',
              acceptedBy: user.uid,
              acceptedAt: serverTimestamp(),
            });
          }

          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, `members/${user.uid}`);
          }
        } else {
          const data = snap.data() as MemberPublic;
          if (data.status !== 'suspended') {
            try {
              await updateDoc(memberRef, {
                displayName: clampStr(user.displayName || data.displayName || 'Usuario', 80),
                ...(user.photoURL ? { photoURL: clampStr(user.photoURL, 500) } : {}),
                lastSeenAt: serverTimestamp(),
                updatedAt: serverTimestamp(),
              });
            } catch (err) {
              console.warn('No se pudo actualizar presencia inicial:', err);
            }
          }
        }

        unsubscribeMember = onSnapshot(
          memberRef,
          (docSnap) => {
            if (docSnap.exists()) {
              setMember(docSnap.data() as MemberPublic);
            } else {
              setMember(null);
            }
            setAuthReady(true);
          },
          (err) => {
            handleFirestoreError(err, OperationType.GET, `members/${user.uid}`);
          }
        );

        heartbeatTimer = window.setInterval(async () => {
          if (!auth.currentUser) return;
          try {
            await updateDoc(memberRef, {
              lastSeenAt: serverTimestamp(),
              updatedAt: serverTimestamp(),
            });
          } catch {
            // Silently ignore transient heartbeat errors
          }
        }, 120000);
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Error al iniciar sesión.');
        setAuthReady(true);
      }
    });

    return () => {
      unsubscribeAuth();
      if (unsubscribeMember) unsubscribeMember();
      if (heartbeatTimer) window.clearInterval(heartbeatTimer);
    };
  }, []);

  const signInWithGoogle = async () => {
    setSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setAuthError(
        err instanceof Error
          ? err.message
          : 'No se pudo completar el inicio de sesión con Google.'
      );
    } finally {
      setSigningIn(false);
    }
  };

  const signOut = async () => {
    await firebaseSignOut(auth);
    setMember(null);
  };

  const permissions = useMemo(
    () => getPermissions(member?.status === 'active' ? member.role : null),
    [member?.role, member?.status]
  );

  const value: AuthContextValue = {
    authReady,
    firebaseUser,
    member,
    permissions,
    authError,
    signingIn,
    signInWithGoogle,
    signOut,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de AuthProvider.');
  return ctx;
}
