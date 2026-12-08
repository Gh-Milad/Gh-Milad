import {
  collection,
  deleteDoc,
  doc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  CEO_EMAIL,
  db,
  handleFirestoreError,
  OPERATOR_EMAIL,
  OperationType,
  type TeamRole,
} from './firebase';
import type { BrandFrame, ClientIntakeSynthesis } from '../models/canonicalSchemas';

export type CeoReviewStatus = 'draft' | 'pending_review' | 'needs_revision' | 'approved';

export interface SharedWorkspaceRecord {
  workspaceId: string;
  clientBrandName: string;
  clientInstagram: string;
  clientYoutube: string;
  clientGoals: string;
  uploadedFileNames: string[];
  brandFrame: BrandFrame;
  synthesis: ClientIntakeSynthesis | null;
  stage1Output: Record<string, unknown> | null;
  stage2Output: Record<string, unknown> | null;
  stage3Output: Record<string, unknown> | null;
  operatorApprovedStages: {
    stage1_market?: boolean;
    stage2_content?: boolean;
    stage3_scenario?: boolean;
  };
  ceoEmail: string;
  operatorEmail: string;
  ceoReviewStatus: CeoReviewStatus;
  ceoNotes: string;
  ceoReviewedBy: string;
  createdByUid: string;
  createdByEmail: string;
  updatedByUid: string;
  updatedByEmail: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return value;
}

export function makeSafeWorkspaceId(brandName: string): string {
  const slug = brandName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 7);
  return `ws_${slug || 'client'}_${Date.now().toString(36)}_${rand}`;
}

export function subscribeTeamWorkspaces(
  userEmail: string,
  role: TeamRole,
  onData: (items: SharedWorkspaceRecord[]) => void,
  onError: (err: Error) => void
): () => void {
  if (role !== 'ceo' && role !== 'operator') {
    onData([]);
    return () => {};
  }

  const field = role === 'ceo' ? 'ceoEmail' : 'operatorEmail';
  const q = query(
    collection(db, 'workspaces'),
    where(field, '==', userEmail.toLowerCase().trim()),
    limit(30)
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const rows = snapshot.docs.map((d) => d.data() as SharedWorkspaceRecord);
      rows.sort((a, b) => {
        const ta = a.updatedAt?.toMillis?.() ?? 0;
        const tb = b.updatedAt?.toMillis?.() ?? 0;
        return tb - ta;
      });
      onData(rows);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'workspaces');
      } catch (wrapped) {
        onError(wrapped instanceof Error ? wrapped : new Error(String(wrapped)));
      }
    }
  );
}

export interface SaveWorkspaceInput {
  existingWorkspace: SharedWorkspaceRecord | null;
  user: User;
  clientBrandName: string;
  clientInstagram: string;
  clientYoutube: string;
  clientGoals: string;
  uploadedFileNames: string[];
  brandFrame: BrandFrame;
  synthesis: ClientIntakeSynthesis | null;
  stage1Output: Record<string, unknown> | null;
  stage2Output: Record<string, unknown> | null;
  stage3Output: Record<string, unknown> | null;
  operatorApprovedStages: {
    stage1_market?: boolean;
    stage2_content?: boolean;
    stage3_scenario?: boolean;
  };
  nextStatus: 'draft' | 'pending_review';
}

export async function saveWorkspaceRecord(input: SaveWorkspaceInput): Promise<SharedWorkspaceRecord> {
  const userEmail = (input.user.email || '').toLowerCase().trim();
  const safeBrand = (input.clientBrandName || 'New Client').trim().slice(0, 160);
  const safeIg = (input.clientInstagram || '').trim().slice(0, 160);
  const safeYt = (input.clientYoutube || '').trim().slice(0, 240);
  const safeGoals = (input.clientGoals || '').trim().slice(0, 4000);
  const safeFiles = input.uploadedFileNames.slice(0, 10).map((n) => n.slice(0, 200));

  const cleanBrandFrame: BrandFrame = {
    COMPANY_NICHE: String(input.brandFrame.COMPANY_NICHE || '').slice(0, 500),
    TARGET_AUDIENCE: String(input.brandFrame.TARGET_AUDIENCE || '').slice(0, 500),
    BRAND_VOICE: String(input.brandFrame.BRAND_VOICE || '').slice(0, 500),
    BRAND_COLORS: String(input.brandFrame.BRAND_COLORS || '').slice(0, 300),
    TARGET_FORMAT: String(input.brandFrame.TARGET_FORMAT || '').slice(0, 300),
    VIDEO_FORMAT: String(input.brandFrame.VIDEO_FORMAT || '').slice(0, 200),
    VIDEO_DURATION_SEC:
      input.brandFrame.VIDEO_DURATION_SEC === ''
        ? ''
        : Number(input.brandFrame.VIDEO_DURATION_SEC) || 30,
  };

  const cleanApprovedStages = {
    stage1_market: Boolean(input.operatorApprovedStages.stage1_market),
    stage2_content: Boolean(input.operatorApprovedStages.stage2_content),
    stage3_scenario: Boolean(input.operatorApprovedStages.stage3_scenario),
  };

  if (!input.existingWorkspace) {
    const workspaceId = makeSafeWorkspaceId(safeBrand);
    const docRef = doc(db, 'workspaces', workspaceId);
    const payload = stripUndefined({
      workspaceId,
      clientBrandName: safeBrand,
      clientInstagram: safeIg,
      clientYoutube: safeYt,
      clientGoals: safeGoals,
      uploadedFileNames: safeFiles,
      brandFrame: cleanBrandFrame,
      synthesis: input.synthesis ? (input.synthesis as unknown as Record<string, unknown>) : null,
      stage1Output: input.stage1Output ?? null,
      stage2Output: input.stage2Output ?? null,
      stage3Output: input.stage3Output ?? null,
      operatorApprovedStages: cleanApprovedStages,
      ceoEmail: CEO_EMAIL,
      operatorEmail: OPERATOR_EMAIL,
      ceoReviewStatus: input.nextStatus,
      ceoNotes: '',
      ceoReviewedBy: '',
      createdByUid: input.user.uid,
      createdByEmail: userEmail,
      updatedByUid: input.user.uid,
      updatedByEmail: userEmail,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await setDoc(docRef, payload);
      return {
        ...(payload as unknown as SharedWorkspaceRecord),
        createdAt: null,
        updatedAt: null,
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}`);
    }
  } else {
    const workspaceId = input.existingWorkspace.workspaceId;
    const docRef = doc(db, 'workspaces', workspaceId);
    const updatePayload = stripUndefined({
      clientBrandName: safeBrand,
      clientInstagram: safeIg,
      clientYoutube: safeYt,
      clientGoals: safeGoals,
      uploadedFileNames: safeFiles,
      brandFrame: cleanBrandFrame,
      synthesis: input.synthesis ? (input.synthesis as unknown as Record<string, unknown>) : null,
      stage1Output: input.stage1Output ?? null,
      stage2Output: input.stage2Output ?? null,
      stage3Output: input.stage3Output ?? null,
      operatorApprovedStages: cleanApprovedStages,
      ceoReviewStatus: input.nextStatus,
      updatedByUid: input.user.uid,
      updatedByEmail: userEmail,
      updatedAt: serverTimestamp(),
    });

    try {
      await updateDoc(docRef, updatePayload);
      return {
        ...input.existingWorkspace,
        ...(updatePayload as unknown as Partial<SharedWorkspaceRecord>),
      };
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}`);
    }
  }
}

export async function submitCeoReview(
  workspaceId: string,
  ceoUser: User,
  status: 'approved' | 'needs_revision',
  ceoNotes: string
): Promise<void> {
  const email = (ceoUser.email || '').toLowerCase().trim();
  const docRef = doc(db, 'workspaces', workspaceId);
  try {
    await updateDoc(docRef, {
      ceoReviewStatus: status,
      ceoNotes: ceoNotes.trim().slice(0, 2000),
      ceoReviewedBy: email,
      updatedByUid: ceoUser.uid,
      updatedByEmail: email,
      updatedAt: serverTimestamp(),
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}`);
  }
}

export async function deleteWorkspaceByCeo(workspaceId: string): Promise<void> {
  const docRef = doc(db, 'workspaces', workspaceId);
  try {
    await deleteDoc(docRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}`);
  }
}
