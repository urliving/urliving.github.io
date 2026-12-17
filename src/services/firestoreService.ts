import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, clampText, db, handleFirestoreError, OperationType, sanitizeId } from '../lib/firebase';
import { resolveMediaAssetUrl } from '../data/marketplaceCatalog';
import {
  BrokerBargainRecord,
  CreditScoreBand,
  CustomizationRequestRecord,
  Developer,
  EligibilityCheckRecord,
  FinancingMode,
  GLOBAL_FIXED_BROKER_FEE_RATE,
  GovInstituteVerification,
  GovVerificationStatus,
  LegalDocStatus,
  LegalDocType,
  LegalDocumentRecord,
  Listing,
  ListingSpaceSpecs,
  ManagementTicket,
  MarketingSubscriptionRecord,
  MembershipTierId,
  NegotiationMessage,
  NegotiationThread,
  PaidReelAdRecord,
  PaidReelAdTier,
  PaymentPlatform,
  PaymentStage,
  PurchasePlanType,
  ReelComment,
  ReelReview,
  RepresentativeType,
  SiteVisitRecord,
  SoftCopyDocMeta,
  SoftCopyStatus,
  TransactionRecord,
  TransactionStatus,
  UserProfile,
  UserRole,
  VisitMode,
} from '../types/marketplace';
import { SEED_DEVELOPERS } from '../data/marketplaceCatalog';

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (typeof val === 'string') return val;
  if (typeof val === 'object' && val !== null && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  return new Date().toISOString();
}

export async function syncUserProfile(uid: string, displayName: string, email?: string | null): Promise<UserProfile | null> {
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      const data = snap.data();
      return {
        uid: data.uid,
        displayName: data.displayName,
        email: data.email,
        role: data.role as UserRole,
        memberPosition: data.memberPosition,
        membershipTier: (data.membershipTier as MembershipTierId) || 'none',
        membershipStatus: data.membershipStatus || 'Free Member',
        loyaltyPoints: typeof data.loyaltyPoints === 'number' ? data.loyaltyPoints : undefined,
        lifetimePointsEarned: typeof data.lifetimePointsEarned === 'number' ? data.lifetimePointsEarned : undefined,
        savedListingIds: Array.isArray(data.savedListingIds) ? data.savedListingIds : [],
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    }
    const payload = {
      uid,
      displayName: clampText(displayName || 'Marketplace Member', 100),
      ...(email ? { email: clampText(email, 200) } : {}),
      role: 'buyer' as UserRole,
      memberPosition: 'Buyer',
      membershipTier: 'none' as MembershipTierId,
      membershipStatus: 'Free Member' as const,
      loyaltyPoints: 250,
      lifetimePointsEarned: 250,
      savedListingIds: [] as string[],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      uid,
      displayName: payload.displayName,
      email: email || undefined,
      role: 'buyer',
      memberPosition: 'Buyer',
      membershipTier: 'none',
      membershipStatus: 'Free Member',
      loyaltyPoints: 250,
      lifetimePointsEarned: 250,
      savedListingIds: [],
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function updateUserRole(uid: string, role: UserRole) {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserMemberAccount(
  uid: string,
  updates: {
    memberPosition?: string;
    membershipTier?: MembershipTierId;
    membershipStatus?: 'Free Member' | 'Active Paid Member';
    loyaltyPoints?: number;
    lifetimePointsEarned?: number;
  }
) {
  const path = `users/${uid}`;
  const cleanUpdates: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.memberPosition) {
    cleanUpdates.memberPosition = clampText(updates.memberPosition, 80);
  }
  if (updates.membershipTier) {
    cleanUpdates.membershipTier = updates.membershipTier;
  }
  if (updates.membershipStatus) {
    cleanUpdates.membershipStatus = updates.membershipStatus;
  }
  if (typeof updates.loyaltyPoints === 'number') {
    cleanUpdates.loyaltyPoints = Math.max(0, Math.round(updates.loyaltyPoints));
  }
  if (typeof updates.lifetimePointsEarned === 'number') {
    cleanUpdates.lifetimePointsEarned = Math.max(0, Math.round(updates.lifetimePointsEarned));
  }
  try {
    await updateDoc(doc(db, 'users', uid), cleanUpdates);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function toggleSavedListing(uid: string, listingId: string, currentlySaved: boolean, currentIds: string[]): Promise<string[]> {
  const path = `users/${uid}`;
  const nextIds = currentlySaved
    ? currentIds.filter((id) => id !== listingId)
    : Array.from(new Set([...currentIds, listingId])).slice(0, 50);
  try {
    await updateDoc(doc(db, 'users', uid), {
      savedListingIds: nextIds,
      updatedAt: serverTimestamp(),
    });
    return nextIds;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Ensures a catalog developer + listing exist in Firestore before referencing them in foreign-keyed
 * interactions (likes, comments, transactions, legal docs, site visits, chat, tickets).
 */
export async function ensureListingInFirestore(listing: Listing): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) return;

  const devId = sanitizeId(listing.developerId);
  const devRef = doc(db, 'developers', devId);
  try {
    const devSnap = await getDoc(devRef);
    if (!devSnap.exists()) {
      const seedDev = SEED_DEVELOPERS.find((d) => d.id === listing.developerId);
      await setDoc(devRef, {
        id: devId,
        brandName: clampText(seedDev?.brandName || listing.developerName, 120),
        tagline: clampText(seedDev?.tagline || 'Verified apartment construction company.', 240),
        hqCity: clampText(seedDev?.hqCity || listing.city, 100),
        foundedYear: seedDev?.foundedYear || 2015,
        verifiedLicense: clampText(seedDev?.verifiedLicense || 'DEV-LIC-2026', 80),
        totalSold: seedDev?.totalSold ?? listing.soldCount,
        totalRented: seedDev?.totalRented ?? listing.rentedCount,
        rating: seedDev?.rating ?? 4.8,
        completedProjects: seedDev?.completedProjects ?? 5,
        ownerId: uid,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `developers/${devId}`);
  }

  const lstId = sanitizeId(listing.id);
  const lstRef = doc(db, 'listings', lstId);
  try {
    const lstSnap = await getDoc(lstRef);
    if (!lstSnap.exists()) {
      await setDoc(lstRef, {
        developerId: devId,
        developerName: clampText(listing.developerName, 120),
        ownerId: uid,
        title: clampText(listing.title, 160),
        buildingName: clampText(listing.buildingName, 120),
        unitNumber: clampText(listing.unitNumber || '1A', 32),
        propertyCategory: listing.propertyCategory || 'Residential',
        propertySubtype: listing.propertySubtype || 'Apartment',
        listingType: listing.listingType,
        status: listing.status,
        price: Number(listing.price),
        monthlyRent: Number(listing.monthlyRent),
        zestimate: Number(listing.zestimate),
        rentZestimate: Number(listing.rentZestimate),
        hoaMonthly: Number(listing.hoaMonthly),
        beds: Math.round(listing.beds),
        baths: Number(listing.baths),
        sqft: Math.round(listing.sqft),
        floor: Math.round(listing.floor || 1),
        totalFloors: Math.round(listing.totalFloors || 10),
        yearBuilt: Math.round(listing.yearBuilt || 2025),
        city: clampText(listing.city, 80),
        neighborhood: clampText(listing.neighborhood || listing.city, 100),
        streetAddress: clampText(listing.streetAddress, 200),
        lat: Number(listing.lat),
        lng: Number(listing.lng),
        heroImage: clampText(listing.heroImage, 500),
        panoramaImage: clampText(listing.panoramaImage, 500),
        reelDurationSeconds: Math.min(900, Math.max(300, Math.round(listing.reelDurationSeconds))),
        ...(listing.reelVideoUrl ? { reelVideoUrl: clampText(listing.reelVideoUrl, 500) } : {}),
        reelDescription: clampText(listing.reelDescription, 4000),
        facilities: listing.facilities.slice(0, 15),
        soldCount: Math.round(listing.soldCount),
        rentedCount: Math.round(listing.rentedCount),
        pastHistory: listing.pastHistory.slice(0, 12),
        likesCount: Math.round(listing.likesCount),
        commentsCount: Math.round(listing.commentsCount),
        ratingAvg: Number(listing.ratingAvg),
        ratingCount: Math.round(listing.ratingCount),
        isPublished: true,
        ...(listing.spaceSpecs ? { spaceSpecs: listing.spaceSpecs } : {}),
        ...(listing.discountPercent ? { discountPercent: Number(listing.discountPercent) } : {}),
        ...(listing.offerHeadline ? { offerHeadline: clampText(listing.offerHeadline, 160) } : {}),
        ...(listing.isPromotedAd ? { isPromotedAd: true } : {}),
        ...(listing.adTier ? { adTier: listing.adTier } : {}),
        ...(listing.walkScore !== undefined ? { walkScore: Math.round(listing.walkScore) } : {}),
        ...(listing.transitScore !== undefined ? { transitScore: Math.round(listing.transitScore) } : {}),
        ...(listing.schoolRating !== undefined ? { schoolRating: Number(listing.schoolRating) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${lstId}`);
  }
}

export async function fetchPublishedListings(): Promise<Listing[]> {
  const path = 'listings';
  try {
    const q = query(collection(db, path), where('isPublished', '==', true), limit(50));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        developerId: data.developerId,
        developerName: data.developerName,
        ownerId: data.ownerId,
        title: data.title,
        buildingName: data.buildingName,
        unitNumber: data.unitNumber || 'Unit 1',
        propertyCategory: data.propertyCategory || 'Residential',
        propertySubtype: data.propertySubtype || 'Apartment',
        listingType: data.listingType,
        status: data.status,
        price: data.price,
        monthlyRent: data.monthlyRent,
        zestimate: data.zestimate || data.price,
        rentZestimate: data.rentZestimate || data.monthlyRent,
        hoaMonthly: data.hoaMonthly || 650,
        beds: data.beds,
        baths: data.baths,
        sqft: data.sqft,
        floor: data.floor || 1,
        totalFloors: data.totalFloors || 12,
        yearBuilt: data.yearBuilt || 2025,
        city: data.city,
        neighborhood: data.neighborhood || data.city,
        streetAddress: data.streetAddress,
        lat: data.lat,
        lng: data.lng,
        heroImage: resolveMediaAssetUrl(data.heroImage),
        panoramaImage: resolveMediaAssetUrl(data.panoramaImage),
        reelDurationSeconds: data.reelDurationSeconds,
        reelVideoUrl: data.reelVideoUrl,
        reelDescription: data.reelDescription,
        facilities: Array.isArray(data.facilities) ? data.facilities : [],
        soldCount: data.soldCount || 0,
        rentedCount: data.rentedCount || 0,
        pastHistory: Array.isArray(data.pastHistory) ? data.pastHistory : [],
        likesCount: data.likesCount || 0,
        commentsCount: data.commentsCount || 0,
        ratingAvg: data.ratingAvg || 4.8,
        ratingCount: data.ratingCount || 1,
        isPublished: Boolean(data.isPublished),
        ...(data.spaceSpecs ? { spaceSpecs: data.spaceSpecs as ListingSpaceSpecs } : {}),
        ...(data.discountPercent ? { discountPercent: Number(data.discountPercent) } : {}),
        ...(data.offerHeadline ? { offerHeadline: String(data.offerHeadline) } : {}),
        ...(data.isPromotedAd ? { isPromotedAd: Boolean(data.isPromotedAd) } : {}),
        ...(data.adTier ? { adTier: data.adTier as PaidReelAdTier } : {}),
        ...(data.walkScore !== undefined ? { walkScore: Number(data.walkScore) } : {}),
        ...(data.transitScore !== undefined ? { transitScore: Number(data.transitScore) } : {}),
        ...(data.schoolRating !== undefined ? { schoolRating: Number(data.schoolRating) } : {}),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchActiveDevelopers(): Promise<Developer[]> {
  const path = 'developers';
  try {
    const q = query(collection(db, path), where('isActive', '==', true), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        brandName: data.brandName,
        tagline: data.tagline || '',
        hqCity: data.hqCity,
        foundedYear: data.foundedYear || 2018,
        verifiedLicense: data.verifiedLicense || 'VERIFIED',
        totalSold: data.totalSold || 0,
        totalRented: data.totalRented || 0,
        rating: data.rating || 4.8,
        completedProjects: data.completedProjects || 1,
        ownerId: data.ownerId,
        isActive: Boolean(data.isActive),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function publishDeveloperListing(listing: Listing, developer?: Developer): Promise<void> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required');

  const devId = sanitizeId(listing.developerId);
  const devRef = doc(db, 'developers', devId);
  try {
    const existingDev = await getDoc(devRef);
    if (!existingDev.exists() && developer) {
      await setDoc(devRef, {
        id: devId,
        brandName: clampText(developer.brandName, 120),
        tagline: clampText(developer.tagline, 240),
        hqCity: clampText(developer.hqCity, 100),
        foundedYear: Math.round(developer.foundedYear || 2020),
        verifiedLicense: clampText(developer.verifiedLicense || 'DEV-NEW-2026', 80),
        totalSold: Math.round(developer.totalSold || 0),
        totalRented: Math.round(developer.totalRented || 0),
        rating: Number(developer.rating || 5),
        completedProjects: Math.round(developer.completedProjects || 1),
        ownerId: uid,
        isActive: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `developers/${devId}`);
  }

  const lstId = sanitizeId(listing.id);
  try {
    await setDoc(doc(db, 'listings', lstId), {
      developerId: devId,
      developerName: clampText(listing.developerName, 120),
      ownerId: uid,
      title: clampText(listing.title, 160),
      buildingName: clampText(listing.buildingName, 120),
      unitNumber: clampText(listing.unitNumber, 32),
      propertyCategory: listing.propertyCategory || 'Residential',
      propertySubtype: listing.propertySubtype || 'Apartment',
      listingType: listing.listingType,
      status: listing.status,
      price: Number(listing.price),
      monthlyRent: Number(listing.monthlyRent),
      zestimate: Number(listing.zestimate),
      rentZestimate: Number(listing.rentZestimate),
      hoaMonthly: Number(listing.hoaMonthly),
      beds: Math.round(listing.beds),
      baths: Number(listing.baths),
      sqft: Math.round(listing.sqft),
      floor: Math.round(listing.floor),
      totalFloors: Math.round(listing.totalFloors),
      yearBuilt: Math.round(listing.yearBuilt),
      city: clampText(listing.city, 80),
      neighborhood: clampText(listing.neighborhood, 100),
      streetAddress: clampText(listing.streetAddress, 200),
      lat: Number(listing.lat),
      lng: Number(listing.lng),
      heroImage: clampText(listing.heroImage, 500),
      panoramaImage: clampText(listing.panoramaImage, 500),
      reelDurationSeconds: Math.min(900, Math.max(300, Math.round(listing.reelDurationSeconds))),
      ...(listing.reelVideoUrl ? { reelVideoUrl: clampText(listing.reelVideoUrl, 500) } : {}),
      reelDescription: clampText(listing.reelDescription, 4000),
      facilities: listing.facilities.slice(0, 15),
      soldCount: Math.round(listing.soldCount),
      rentedCount: Math.round(listing.rentedCount),
      pastHistory: listing.pastHistory.slice(0, 12),
      likesCount: 0,
      commentsCount: 0,
      ratingAvg: 5,
      ratingCount: 1,
      isPublished: true,
      ...(listing.spaceSpecs ? { spaceSpecs: listing.spaceSpecs } : {}),
      ...(listing.discountPercent ? { discountPercent: Number(listing.discountPercent) } : {}),
      ...(listing.offerHeadline ? { offerHeadline: clampText(listing.offerHeadline, 160) } : {}),
      ...(listing.isPromotedAd ? { isPromotedAd: true } : {}),
      ...(listing.adTier ? { adTier: listing.adTier } : {}),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${lstId}`);
  }
}

export async function toggleReelLike(listing: Listing, currentlyLiked: boolean): Promise<boolean> {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Sign in required');
  await ensureListingInFirestore(listing);

  const lstId = sanitizeId(listing.id);
  const likeRef = doc(db, 'listings', lstId, 'likes', uid);
  const lstRef = doc(db, 'listings', lstId);
  try {
    const batch = writeBatch(db);
    if (currentlyLiked) {
      batch.delete(likeRef);
      batch.update(lstRef, {
        likesCount: increment(-1),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.set(likeRef, {
        userId: uid,
        listingId: lstId,
        createdAt: serverTimestamp(),
      });
      batch.update(lstRef, {
        likesCount: increment(1),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return !currentlyLiked;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${lstId}/likes/${uid}`);
  }
}

export async function checkUserLikedReel(listingId: string, uid: string): Promise<boolean> {
  const lstId = sanitizeId(listingId);
  try {
    const snap = await getDoc(doc(db, 'listings', lstId, 'likes', uid));
    return snap.exists();
  } catch {
    return false;
  }
}

export async function fetchReelComments(listingId: string): Promise<ReelComment[]> {
  const lstId = sanitizeId(listingId);
  const path = `listings/${lstId}/comments`;
  try {
    const q = query(collection(db, 'listings', lstId, 'comments'), where('listingId', '==', lstId), limit(40));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          userId: data.userId,
          authorName: data.authorName,
          listingId: data.listingId,
          text: data.text,
          createdAt: toIso(data.createdAt),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function addReelComment(listing: Listing, text: string): Promise<ReelComment> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(listing);

  const lstId = sanitizeId(listing.id);
  const commentId = `cmt-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const authorName = clampText(user.displayName || user.email?.split('@')[0] || 'Buyer', 80);
  const cleanText = clampText(text, 1000);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'listings', lstId, 'comments', commentId), {
      userId: user.uid,
      authorName,
      listingId: lstId,
      text: cleanText,
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'listings', lstId), {
      commentsCount: increment(1),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
    return {
      id: commentId,
      userId: user.uid,
      authorName,
      listingId: lstId,
      text: cleanText,
      createdAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${lstId}/comments/${commentId}`);
  }
}

export async function fetchReelReviews(listingId: string): Promise<ReelReview[]> {
  const lstId = sanitizeId(listingId);
  const path = `listings/${lstId}/reviews`;
  try {
    const q = query(collection(db, 'listings', lstId, 'reviews'), where('listingId', '==', lstId), limit(30));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        userId: data.userId,
        authorName: data.authorName,
        listingId: data.listingId,
        stars: data.stars,
        reviewText: data.reviewText,
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function submitReelReview(listing: Listing, stars: number, reviewText: string): Promise<ReelReview> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(listing);

  const lstId = sanitizeId(listing.id);
  const reviewRef = doc(db, 'listings', lstId, 'reviews', user.uid);
  const authorName = clampText(user.displayName || user.email?.split('@')[0] || 'Reviewer', 80);
  const cleanReview = clampText(reviewText, 800);
  const safeStars = Math.min(5, Math.max(1, Math.round(stars)));

  try {
    const existing = await getDoc(reviewRef);
    if (existing.exists()) {
      await updateDoc(reviewRef, {
        stars: safeStars,
        ...(cleanReview ? { reviewText: cleanReview } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(reviewRef, {
        userId: user.uid,
        authorName,
        listingId: lstId,
        stars: safeStars,
        ...(cleanReview ? { reviewText: cleanReview } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    const newCount = existing.exists() ? listing.ratingCount : listing.ratingCount + 1;
    const newAvg = Number(
      (((listing.ratingAvg * listing.ratingCount) + safeStars) / Math.max(1, newCount)).toFixed(1)
    );
    await updateDoc(doc(db, 'listings', lstId), {
      ratingAvg: Math.min(5, newAvg),
      ratingCount: newCount,
      updatedAt: serverTimestamp(),
    });
    return {
      id: user.uid,
      userId: user.uid,
      authorName,
      listingId: lstId,
      stars: safeStars,
      reviewText: cleanReview,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `listings/${lstId}/reviews/${user.uid}`);
  }
}

// --- Transactions & Online Money Transfer ---
export function subscribeTransactions(uid: string, onData: (items: TransactionRecord[]) => void) {
  const path = 'transactions';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            transactionType: data.transactionType,
            purchasePlan: data.purchasePlan,
            countryCode: data.countryCode,
            paymentPlatform: data.paymentPlatform,
            paymentStage: data.paymentStage,
            financingMode: data.financingMode,
            amount: data.amount,
            currency: data.currency,
            referenceCode: data.referenceCode,
            bankDispatchRef: data.bankDispatchRef,
            govDispatchRef: data.govDispatchRef,
            brokerFeeAmount: data.brokerFeeAmount,
            negotiatedDiscountPct: data.negotiatedDiscountPct,
            recipientParty: data.recipientParty,
            status: data.status,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as TransactionRecord;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createTransaction(params: {
  listing: Listing;
  transactionType: 'purchase' | 'rent' | 'ad';
  purchasePlan?: PurchasePlanType;
  countryCode?: string;
  paymentPlatform: PaymentPlatform;
  paymentStage: PaymentStage;
  financingMode: FinancingMode;
  amount: number;
  referenceCode: string;
  bankDispatchRef?: string;
  govDispatchRef?: string;
  brokerFeeAmount?: number;
  negotiatedDiscountPct?: number;
  recipientParty?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const txId = `tx-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const lstId = sanitizeId(params.listing.id);
  try {
    await setDoc(doc(db, 'transactions', txId), {
      buyerId: user.uid,
      listingId: lstId,
      listingTitle: clampText(params.listing.title, 160),
      developerName: clampText(params.listing.developerName, 120),
      transactionType: params.transactionType,
      ...(params.purchasePlan ? { purchasePlan: params.purchasePlan } : {}),
      ...(params.countryCode ? { countryCode: clampText(params.countryCode, 8) } : {}),
      paymentPlatform: params.paymentPlatform,
      paymentStage: params.paymentStage,
      financingMode: params.financingMode,
      amount: Math.max(1, Number(params.amount)),
      currency: 'USD',
      referenceCode: clampText(params.referenceCode, 64),
      ...(params.bankDispatchRef ? { bankDispatchRef: clampText(params.bankDispatchRef, 80) } : {}),
      ...(params.govDispatchRef ? { govDispatchRef: clampText(params.govDispatchRef, 80) } : {}),
      ...(params.brokerFeeAmount !== undefined ? { brokerFeeAmount: Math.max(0, Number(params.brokerFeeAmount)) } : {}),
      ...(params.negotiatedDiscountPct !== undefined ? { negotiatedDiscountPct: Math.max(0, Math.min(50, Number(params.negotiatedDiscountPct))) } : {}),
      ...(params.recipientParty ? { recipientParty: clampText(params.recipientParty, 140) } : {}),
      status: 'Escrow Locked',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return txId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `transactions/${txId}`);
  }
}

export async function advanceTransactionStatus(txId: string, nextStatus: TransactionStatus) {
  const path = `transactions/${txId}`;
  try {
    await updateDoc(doc(db, 'transactions', txId), {
      status: nextStatus,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Legal Documentation ---
export function subscribeLegalDocuments(uid: string, onData: (items: LegalDocumentRecord[]) => void) {
  const path = 'legalDocuments';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            transactionId: data.transactionId,
            developerName: data.developerName,
            docType: data.docType,
            status: data.status,
            signerName: data.signerName,
            documentHash: data.documentHash,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as LegalDocumentRecord;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createLegalDocument(params: {
  listing: Listing;
  docType: LegalDocType;
  transactionId?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const docId = `doc-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const hash = `SHA256-${Math.random().toString(16).slice(2, 10).toUpperCase()}-${Date.now().toString().slice(-4)}`;
  try {
    await setDoc(doc(db, 'legalDocuments', docId), {
      buyerId: user.uid,
      listingId: sanitizeId(params.listing.id),
      listingTitle: clampText(params.listing.title, 160),
      ...(params.transactionId ? { transactionId: sanitizeId(params.transactionId) } : {}),
      developerName: clampText(params.listing.developerName, 120),
      docType: params.docType,
      status: 'Awaiting Signature' as LegalDocStatus,
      documentHash: hash,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return docId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `legalDocuments/${docId}`);
  }
}

export async function updateLegalDocumentStatus(docId: string, status: LegalDocStatus, signerName?: string) {
  const path = `legalDocuments/${docId}`;
  try {
    await updateDoc(doc(db, 'legalDocuments', docId), {
      status,
      ...(signerName ? { signerName: clampText(signerName, 100) } : {}),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Buyer Eligibility Soft-Copy Test & Gov Institute Double Verification ---
export function subscribeEligibilityChecks(
  uid: string,
  onData: (items: EligibilityCheckRecord[]) => void
) {
  const path = 'eligibilityChecks';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            buyerName: data.buyerName,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            companyAgentName: data.companyAgentName,
            monthlyIncome: data.monthlyIncome,
            liquidFunds: data.liquidFunds,
            creditScoreBand: data.creditScoreBand,
            softCopyDocs: Array.isArray(data.softCopyDocs) ? data.softCopyDocs : [],
            softCopyStatus: data.softCopyStatus,
            softCopyScore: data.softCopyScore,
            softCopySummary: data.softCopySummary,
            govInstitutes: Array.isArray(data.govInstitutes) ? data.govInstitutes : [],
            govVerificationStatus: data.govVerificationStatus,
            verifiedByAgentName: data.verifiedByAgentName,
            govCertificateId: data.govCertificateId,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as EligibilityCheckRecord;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function saveSoftCopyEligibilityResult(params: {
  listing: Listing;
  monthlyIncome: number;
  liquidFunds: number;
  creditScoreBand: CreditScoreBand;
  softCopyDocs: SoftCopyDocMeta[];
  softCopyStatus: SoftCopyStatus;
  softCopyScore: number;
  softCopySummary: string;
  govInstitutes: GovInstituteVerification[];
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const lstId = sanitizeId(params.listing.id);
  const checkId = sanitizeId(`elig-${user.uid.slice(0, 12)}-${lstId}`);
  const checkRef = doc(db, 'eligibilityChecks', checkId);
  const companyAgentName = clampText(
    params.listing.companyAgentName || `${params.listing.developerName} Direct Agent`,
    100
  );

  try {
    const existing = await getDoc(checkRef);
    const cleanDocs = params.softCopyDocs.slice(0, 6);
    const cleanScore = Math.min(100, Math.max(0, Math.round(params.softCopyScore)));
    const cleanSummary = clampText(params.softCopySummary, 1200);

    if (existing.exists()) {
      const existingData = existing.data();
      if (existingData.govVerificationStatus === 'Double Verified') {
        return checkId;
      }
      await updateDoc(checkRef, {
        monthlyIncome: Math.max(0, Number(params.monthlyIncome)),
        liquidFunds: Math.max(0, Number(params.liquidFunds)),
        creditScoreBand: params.creditScoreBand,
        softCopyDocs: cleanDocs,
        softCopyStatus: params.softCopyStatus,
        softCopyScore: cleanScore,
        softCopySummary: cleanSummary,
        govVerificationStatus: 'Not Started' as GovVerificationStatus,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(checkRef, {
        buyerId: user.uid,
        buyerName: clampText(user.displayName || user.email?.split('@')[0] || 'Buyer', 100),
        listingId: lstId,
        listingTitle: clampText(params.listing.title, 160),
        developerName: clampText(params.listing.developerName, 120),
        companyAgentName,
        monthlyIncome: Math.max(0, Number(params.monthlyIncome)),
        liquidFunds: Math.max(0, Number(params.liquidFunds)),
        creditScoreBand: params.creditScoreBand,
        softCopyDocs: cleanDocs,
        softCopyStatus: params.softCopyStatus,
        softCopyScore: cleanScore,
        softCopySummary: cleanSummary,
        govInstitutes: params.govInstitutes.slice(0, 5),
        govVerificationStatus: 'Not Started' as GovVerificationStatus,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return checkId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `eligibilityChecks/${checkId}`);
  }
}

export async function completeGovDoubleVerification(params: {
  checkId: string;
  agentName: string;
  govInstitutes: GovInstituteVerification[];
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');

  const safeId = sanitizeId(params.checkId);
  const certId = `GOV-DV-${Date.now().toString().slice(-6)}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;
  const path = `eligibilityChecks/${safeId}`;
  try {
    await updateDoc(doc(db, 'eligibilityChecks', safeId), {
      govInstitutes: params.govInstitutes.slice(0, 5),
      govVerificationStatus: 'Double Verified' as GovVerificationStatus,
      verifiedByAgentName: clampText(params.agentName, 100),
      govCertificateId: certId,
      updatedAt: serverTimestamp(),
    });
    return certId;
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Site Visits (Gated on Eligibility & Double Verification) ---
export function subscribeSiteVisits(uid: string, onData: (items: SiteVisitRecord[]) => void) {
  const path = 'siteVisits';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            visitMode: data.visitMode,
            representativeType: data.representativeType,
            representativeName: data.representativeName,
            scheduledDate: data.scheduledDate,
            scheduledTime: data.scheduledTime,
            notes: data.notes,
            eligibilityCheckId: data.eligibilityCheckId || '',
            govCertificateId: data.govCertificateId,
            handedOverFromBroker: Boolean(data.handedOverFromBroker),
            brokerName: data.brokerName,
            handoverTimestamp: data.handoverTimestamp,
            status: data.status,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as SiteVisitRecord;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createSiteVisit(params: {
  listing: Listing;
  visitMode: VisitMode;
  representativeType: RepresentativeType;
  representativeName: string;
  scheduledDate: string;
  scheduledTime: string;
  eligibilityCheckId: string;
  govCertificateId?: string;
  handedOverFromBroker?: boolean;
  brokerName?: string;
  notes?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const visitId = `sv-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const handoverTs = params.handedOverFromBroker ? new Date().toISOString() : undefined;
  try {
    await setDoc(doc(db, 'siteVisits', visitId), {
      buyerId: user.uid,
      listingId: sanitizeId(params.listing.id),
      listingTitle: clampText(params.listing.title, 160),
      developerName: clampText(params.listing.developerName, 120),
      visitMode: params.visitMode,
      representativeType: params.representativeType,
      representativeName: clampText(params.representativeName, 100),
      scheduledDate: clampText(params.scheduledDate, 20),
      scheduledTime: clampText(params.scheduledTime, 20),
      eligibilityCheckId: sanitizeId(params.eligibilityCheckId),
      ...(params.govCertificateId ? { govCertificateId: clampText(params.govCertificateId, 80) } : {}),
      ...(params.handedOverFromBroker !== undefined ? { handedOverFromBroker: params.handedOverFromBroker } : {}),
      ...(params.brokerName ? { brokerName: clampText(params.brokerName, 100) } : {}),
      ...(handoverTs ? { handoverTimestamp: handoverTs } : {}),
      ...(params.notes ? { notes: clampText(params.notes, 500) } : {}),
      status: 'Confirmed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return visitId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `siteVisits/${visitId}`);
  }
}

export async function updateSiteVisitStatus(visitId: string, status: SiteVisitRecord['status']) {
  const path = `siteVisits/${visitId}`;
  try {
    await updateDoc(doc(db, 'siteVisits', visitId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Real-Time Negotiations & Chat (AI Robot Broker -> Company Agent Handover) ---
export function subscribeNegotiations(uid: string, onData: (threads: NegotiationThread[]) => void) {
  const path = 'negotiations';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            buyerName: data.buyerName,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            representativeType: data.representativeType,
            representativeName: data.representativeName,
            askingPrice: data.askingPrice,
            latestOfferAmount: data.latestOfferAmount,
            lastMessagePreview: data.lastMessagePreview,
            handoverStatus: data.handoverStatus,
            handedOverToAgentName: data.handedOverToAgentName,
            handedOverAt: data.handedOverAt,
            status: data.status,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as NegotiationThread;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export function subscribeThreadMessages(threadId: string, onData: (msgs: NegotiationMessage[]) => void) {
  const path = `negotiations/${threadId}/messages`;
  const q = query(collection(db, 'negotiations', threadId, 'messages'), orderBy('createdAt', 'asc'), limit(100));
  return onSnapshot(
    q,
    (snap) => {
      const msgs = snap.docs.map((d) => {
        const data = d.data();
        return {
          id: d.id,
          senderId: data.senderId,
          senderName: data.senderName,
          senderRole: data.senderRole,
          text: data.text,
          messageType: data.messageType,
          offerAmount: data.offerAmount,
          createdAt: toIso(data.createdAt),
        } as NegotiationMessage;
      });
      onData(msgs);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function openOrCreateNegotiation(params: {
  listing: Listing;
  representativeType: RepresentativeType;
  representativeName: string;
  initialMessage?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const lstId = sanitizeId(params.listing.id);
  const threadId = sanitizeId(`neg-${user.uid.slice(0, 12)}-${lstId}`);
  const threadRef = doc(db, 'negotiations', threadId);
  const isRobotBroker = params.representativeType === 'Freelance Broker';

  try {
    const existing = await getDoc(threadRef);
    if (!existing.exists()) {
      const buyerName = clampText(user.displayName || user.email?.split('@')[0] || 'Buyer', 100);
      const preview = clampText(
        params.initialMessage ||
          (isRobotBroker
            ? `Connected with AI Robot Freelance Broker (${params.representativeName}) for pre-visit pricing & eligibility guidance.`
            : `Opened negotiation with ${params.representativeName}`),
        240
      );
      await setDoc(threadRef, {
        buyerId: user.uid,
        buyerName,
        listingId: lstId,
        listingTitle: clampText(params.listing.title, 160),
        developerName: clampText(params.listing.developerName, 120),
        representativeType: params.representativeType,
        representativeName: clampText(params.representativeName, 100),
        askingPrice: params.listing.listingType === 'rent' ? params.listing.monthlyRent : params.listing.price,
        lastMessagePreview: preview,
        handoverStatus: isRobotBroker ? 'ai_robot_broker' : 'handed_over_to_agent',
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      const msgId = `msg-${Date.now()}`;
      await setDoc(doc(db, 'negotiations', threadId, 'messages', msgId), {
        senderId: user.uid,
        senderName: isRobotBroker ? clampText(`${params.representativeName} (AI Robot Broker)`, 100) : buyerName,
        senderRole: isRobotBroker ? 'broker' : 'buyer',
        text: isRobotBroker
          ? `Hello ${buyerName} — I am ${params.representativeName}, your AI Robot Freelance Broker for ${params.listing.buildingName} (${params.listing.unitNumber}). I will handle your pre-visit pricing questions, offer prep, and soft-copy eligibility guidance until your site visit is scheduled, at which point I hand everything over to ${params.listing.companyAgentName || params.listing.developerName + ' Direct Agent'}.`
          : preview,
        messageType: 'text',
        createdAt: serverTimestamp(),
      });
    }
    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `negotiations/${threadId}`);
  }
}

export async function handoverThreadToCompanyAgent(params: {
  listing: Listing;
  companyAgentName: string;
  brokerName: string;
  scheduledDate: string;
  scheduledTime: string;
  visitMode: VisitMode;
  govCertificateId?: string;
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const lstId = sanitizeId(params.listing.id);
  const threadId = sanitizeId(`neg-${user.uid.slice(0, 12)}-${lstId}`);
  const threadRef = doc(db, 'negotiations', threadId);
  const nowIso = new Date().toISOString();
  const handoverNote = clampText(
    `[Site Visit Handover] AI Robot Freelance Broker (${params.brokerName}) has handed over this deal to Construction Company Agent ${params.companyAgentName}. ${params.visitMode} confirmed for ${params.scheduledDate} at ${params.scheduledTime}${params.govCertificateId ? ` (Gov Double-Verified Cert: ${params.govCertificateId})` : ''}.`,
    1200
  );

  try {
    const existing = await getDoc(threadRef);
    const batch = writeBatch(db);
    if (!existing.exists()) {
      const buyerName = clampText(user.displayName || user.email?.split('@')[0] || 'Buyer', 100);
      batch.set(threadRef, {
        buyerId: user.uid,
        buyerName,
        listingId: lstId,
        listingTitle: clampText(params.listing.title, 160),
        developerName: clampText(params.listing.developerName, 120),
        representativeType: 'Construction Company Agent',
        representativeName: clampText(params.companyAgentName, 100),
        askingPrice: params.listing.listingType === 'rent' ? params.listing.monthlyRent : params.listing.price,
        lastMessagePreview: clampText(handoverNote, 240),
        handoverStatus: 'handed_over_to_agent',
        handedOverToAgentName: clampText(params.companyAgentName, 100),
        handedOverAt: nowIso.slice(0, 40),
        status: 'Active',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(threadRef, {
        representativeType: 'Construction Company Agent',
        representativeName: clampText(params.companyAgentName, 100),
        lastMessagePreview: clampText(handoverNote, 240),
        handoverStatus: 'handed_over_to_agent',
        handedOverToAgentName: clampText(params.companyAgentName, 100),
        handedOverAt: nowIso.slice(0, 40),
        updatedAt: serverTimestamp(),
      });
    }

    const msgId = `msg-ho-${Date.now()}`;
    batch.set(doc(db, 'negotiations', threadId, 'messages', msgId), {
      senderId: user.uid,
      senderName: clampText(params.companyAgentName, 100),
      senderRole: 'agent',
      text: handoverNote,
      messageType: 'visit_ref',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
    return threadId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `negotiations/${threadId}`);
  }
}

export async function sendNegotiationMessage(params: {
  threadId: string;
  text: string;
  messageType: 'text' | 'offer' | 'visit_ref';
  offerAmount?: number;
  senderRole?: 'buyer' | 'agent' | 'broker';
  senderNameOverride?: string;
}) {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');

  const msgId = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const senderName = clampText(
    params.senderNameOverride || user.displayName || user.email?.split('@')[0] || 'Buyer',
    100
  );
  const cleanText = clampText(params.text, 1200);

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'negotiations', params.threadId, 'messages', msgId), {
      senderId: user.uid,
      senderName,
      senderRole: params.senderRole || 'buyer',
      text: cleanText,
      messageType: params.messageType,
      ...(params.offerAmount !== undefined ? { offerAmount: Number(params.offerAmount) } : {}),
      createdAt: serverTimestamp(),
    });
    batch.update(doc(db, 'negotiations', params.threadId), {
      lastMessagePreview: clampText(cleanText, 240),
      ...(params.offerAmount !== undefined ? { latestOfferAmount: Number(params.offerAmount) } : {}),
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `negotiations/${params.threadId}/messages/${msgId}`);
  }
}

// --- Property Management Tickets ---
export function subscribeManagementTickets(uid: string, onData: (items: ManagementTicket[]) => void) {
  const path = 'managementTickets';
  const q = query(collection(db, path), where('residentId', '==', uid), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            residentId: data.residentId,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            unitNumber: data.unitNumber,
            category: data.category,
            title: data.title,
            description: data.description,
            priority: data.priority,
            status: data.status,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as ManagementTicket;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createManagementTicket(params: {
  listing: Listing;
  category: ManagementTicket['category'];
  title: string;
  description: string;
  priority: ManagementTicket['priority'];
}): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const ticketId = `pm-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  try {
    await setDoc(doc(db, 'managementTickets', ticketId), {
      residentId: user.uid,
      listingId: sanitizeId(params.listing.id),
      listingTitle: clampText(params.listing.title, 160),
      unitNumber: clampText(params.listing.unitNumber || 'Unit 1', 32),
      category: params.category,
      title: clampText(params.title, 140),
      description: clampText(params.description, 1000),
      priority: params.priority,
      status: 'Open',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return ticketId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `managementTickets/${ticketId}`);
  }
}

export async function updateManagementTicketStatus(ticketId: string, status: ManagementTicket['status']) {
  const path = `managementTickets/${ticketId}`;
  try {
    await updateDoc(doc(db, 'managementTickets', ticketId), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

// --- Property Customization Requests (Agent Chart Sheet via Email & WhatsApp) ---
export function subscribeCustomizationRequests(
  uid: string,
  onData: (items: CustomizationRequestRecord[]) => void
) {
  const path = 'customizationRequests';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            buyerName: data.buyerName,
            buyerEmail: data.buyerEmail,
            buyerWhatsapp: data.buyerWhatsapp,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            companyAgentName: data.companyAgentName,
            propertyCategory: data.propertyCategory,
            propertySubtype: data.propertySubtype || 'Apartment',
            requestedSpaces: data.requestedSpaces || {},
            finishPackage: data.finishPackage || '',
            smartAndStructuralNotes: data.smartAndStructuralNotes || '',
            estimatedAdjustmentUsd: data.estimatedAdjustmentUsd || 0,
            chartSheetCode: data.chartSheetCode,
            deliveryChannels: Array.isArray(data.deliveryChannels)
              ? data.deliveryChannels
              : ['Email', 'WhatsApp'],
            status: data.status,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as CustomizationRequestRecord;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createCustomizationRequest(params: {
  listing: Listing;
  buyerEmail: string;
  buyerWhatsapp: string;
  requestedSpaces: ListingSpaceSpecs;
  finishPackage: string;
  smartAndStructuralNotes: string;
  estimatedAdjustmentUsd: number;
  deliveryChannels: ('Email' | 'WhatsApp')[];
}): Promise<CustomizationRequestRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const reqId = `cust-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const chartSheetCode = `CHART-${Date.now().toString().slice(-6)}`;
  const companyAgentName = clampText(
    params.listing.companyAgentName || `${params.listing.developerName} Direct Agent`,
    100
  );
  const buyerName = clampText(user.displayName || user.email?.split('@')[0] || 'Customer', 100);
  const nowIso = new Date().toISOString();

  const payload = {
    buyerId: user.uid,
    buyerName,
    buyerEmail: clampText(params.buyerEmail, 200),
    buyerWhatsapp: clampText(params.buyerWhatsapp, 40),
    listingId: sanitizeId(params.listing.id),
    listingTitle: clampText(params.listing.title, 160),
    developerName: clampText(params.listing.developerName, 120),
    companyAgentName,
    propertyCategory: params.listing.propertyCategory || 'Residential',
    propertySubtype: params.listing.propertySubtype || 'Apartment',
    requestedSpaces: params.requestedSpaces,
    finishPackage: clampText(params.finishPackage, 120),
    smartAndStructuralNotes: clampText(params.smartAndStructuralNotes, 1200),
    estimatedAdjustmentUsd: Math.max(0, Math.round(params.estimatedAdjustmentUsd)),
    chartSheetCode,
    deliveryChannels: params.deliveryChannels.slice(0, 2),
    status: 'Chart Sheet Sent (Email & WhatsApp)' as const,
  };

  try {
    await setDoc(doc(db, 'customizationRequests', reqId), {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return {
      id: reqId,
      ...payload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `customizationRequests/${reqId}`);
  }
}

// --- Community Opt-In (WhatsApp Group, Email Newsletter & Advertisements) ---
export function subscribeMarketingSubscription(
  uid: string,
  onData: (item: MarketingSubscriptionRecord | null) => void
) {
  const path = `marketingSubscriptions/${uid}`;
  return onSnapshot(
    doc(db, 'marketingSubscriptions', uid),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const data = snap.data();
      onData({
        id: snap.id,
        userId: data.userId,
        fullName: data.fullName,
        email: data.email,
        whatsappNumber: data.whatsappNumber,
        memberPosition: data.memberPosition || 'Buyer',
        preferredCategory: data.preferredCategory,
        whatsappGroupOptIn: Boolean(data.whatsappGroupOptIn),
        newsletterOptIn: Boolean(data.newsletterOptIn),
        adsOptIn: Boolean(data.adsOptIn),
        referredToMembership: Boolean(data.referredToMembership),
        createdAt: toIso(data.createdAt),
        updatedAt: toIso(data.updatedAt),
      });
    },
    (error) => handleFirestoreError(error, OperationType.GET, path)
  );
}

export async function saveMarketingSubscription(params: {
  fullName: string;
  email: string;
  whatsappNumber: string;
  memberPosition?: string;
  preferredCategory: 'Residential' | 'Business' | 'Both';
  whatsappGroupOptIn: boolean;
  newsletterOptIn: boolean;
  adsOptIn: boolean;
  referredToMembership?: boolean;
}): Promise<MarketingSubscriptionRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');

  const subRef = doc(db, 'marketingSubscriptions', user.uid);
  const existing = await getDoc(subRef);
  const nowIso = new Date().toISOString();
  const cleanPayload = {
    userId: user.uid,
    fullName: clampText(params.fullName || user.displayName || 'Member', 100),
    email: clampText(params.email, 200),
    whatsappNumber: clampText(params.whatsappNumber, 40),
    memberPosition: clampText(params.memberPosition || 'Buyer', 80),
    preferredCategory: params.preferredCategory,
    whatsappGroupOptIn: Boolean(params.whatsappGroupOptIn),
    newsletterOptIn: Boolean(params.newsletterOptIn),
    adsOptIn: Boolean(params.adsOptIn),
    referredToMembership: Boolean(params.referredToMembership),
  };

  try {
    if (existing.exists()) {
      await updateDoc(subRef, {
        ...cleanPayload,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(subRef, {
        ...cleanPayload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: user.uid,
      ...cleanPayload,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `marketingSubscriptions/${user.uid}`);
  }
}

// --- Paid 360° Reel Advertisements ---
export function subscribePaidReelAds(onData: (items: PaidReelAdRecord[]) => void) {
  const path = 'paidReelAds';
  const q = query(collection(db, path), where('status', '==', 'Paid & Active'), limit(40));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            advertiserId: data.advertiserId,
            advertiserName: data.advertiserName,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            developerName: data.developerName,
            adTier: data.adTier as PaidReelAdTier,
            durationDays: data.durationDays,
            priceUsd: data.priceUsd,
            offerHeadline: data.offerHeadline,
            paymentPlatform: data.paymentPlatform as PaymentPlatform,
            referenceCode: data.referenceCode,
            status: data.status,
            estimatedReach: data.estimatedReach || 25000,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as PaidReelAdRecord;
        })
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createPaidReelAd(params: {
  listing: Listing;
  adTier: PaidReelAdTier;
  durationDays: number;
  priceUsd: number;
  offerHeadline: string;
  paymentPlatform: PaymentPlatform;
  estimatedReach: number;
}): Promise<PaidReelAdRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const adId = `ad-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const refCode = `AD-${params.paymentPlatform.replace(/[^A-Z]/gi, '').slice(0, 4).toUpperCase()}-${Date.now().toString().slice(-6)}`;
  const advertiserName = clampText(user.displayName || user.email?.split('@')[0] || 'Advertiser', 100);
  const lstId = sanitizeId(params.listing.id);
  const cleanHeadline = clampText(params.offerHeadline || 'Featured 360° Builder Showcase', 160);
  const nowIso = new Date().toISOString();

  try {
    await setDoc(doc(db, 'paidReelAds', adId), {
      advertiserId: user.uid,
      advertiserName,
      listingId: lstId,
      listingTitle: clampText(params.listing.title, 160),
      developerName: clampText(params.listing.developerName, 120),
      adTier: params.adTier,
      durationDays: Math.max(1, Math.min(365, Math.round(params.durationDays))),
      priceUsd: Math.max(1, Number(params.priceUsd)),
      offerHeadline: cleanHeadline,
      paymentPlatform: params.paymentPlatform,
      referenceCode: refCode,
      status: 'Paid & Active',
      estimatedReach: Math.max(1000, Math.round(params.estimatedReach)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    // Also record ad payment in transaction ledger for full financial auditability
    await createTransaction({
      listing: params.listing,
      transactionType: 'ad',
      paymentPlatform: params.paymentPlatform,
      paymentStage: 'Reel Ad Placement',
      financingMode: 'Cash',
      amount: params.priceUsd,
      referenceCode: refCode,
      recipientParty: 'living.com Global Ad Network',
    });

    return {
      id: adId,
      advertiserId: user.uid,
      advertiserName,
      listingId: lstId,
      listingTitle: params.listing.title,
      developerName: params.listing.developerName,
      adTier: params.adTier,
      durationDays: params.durationDays,
      priceUsd: params.priceUsd,
      offerHeadline: cleanHeadline,
      paymentPlatform: params.paymentPlatform,
      referenceCode: refCode,
      status: 'Paid & Active',
      estimatedReach: params.estimatedReach,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, `paidReelAds/${adId}`);
  }
}

// --- Human Broker Bargains (Globally Fixed 1.5% Broker Fee) ---
export function subscribeBrokerBargains(uid: string, onData: (items: BrokerBargainRecord[]) => void) {
  const path = 'brokerBargains';
  const q = query(collection(db, path), where('buyerId', '==', uid), limit(30));
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs
        .map((d) => {
          const data = d.data();
          return {
            id: d.id,
            buyerId: data.buyerId,
            listingId: data.listingId,
            listingTitle: data.listingTitle,
            brokerName: data.brokerName,
            originalPriceUsd: data.originalPriceUsd,
            negotiatedDiscountPct: data.negotiatedDiscountPct,
            discountedPriceUsd: data.discountedPriceUsd,
            fixedFeeRate: data.fixedFeeRate,
            fixedBrokerFeeUsd: data.fixedBrokerFeeUsd,
            status: data.status,
            paymentReference: data.paymentReference,
            createdAt: toIso(data.createdAt),
            updatedAt: toIso(data.updatedAt),
          } as BrokerBargainRecord;
        })
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      onData(list);
    },
    (error) => handleFirestoreError(error, OperationType.LIST, path)
  );
}

export async function createOrUpdateBrokerBargain(params: {
  listing: Listing;
  negotiatedDiscountPct: number;
  status?: BrokerBargainRecord['status'];
  paymentReference?: string;
}): Promise<BrokerBargainRecord> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in required');
  await ensureListingInFirestore(params.listing);

  const lstId = sanitizeId(params.listing.id);
  const bargainId = sanitizeId(`brk-${user.uid.slice(0, 12)}-${lstId}`);
  const ref = doc(db, 'brokerBargains', bargainId);
  const brokerName = clampText(
    params.listing.freelanceBrokerName || 'Marcus Sterling (Certified Global Broker)',
    100
  );
  const originalPriceUsd = Math.max(0, Number(params.listing.price));
  const clampedDisc = Math.max(0, Math.min(40, Number(params.negotiatedDiscountPct)));
  const discountedPriceUsd = Math.round(originalPriceUsd * (1 - clampedDisc / 100));
  const fixedBrokerFeeUsd = Math.round(discountedPriceUsd * GLOBAL_FIXED_BROKER_FEE_RATE);
  const status = params.status || 'Discount Locked';
  const nowIso = new Date().toISOString();

  try {
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, {
        negotiatedDiscountPct: clampedDisc,
        discountedPriceUsd,
        fixedBrokerFeeUsd,
        status,
        ...(params.paymentReference ? { paymentReference: clampText(params.paymentReference, 80) } : {}),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        buyerId: user.uid,
        listingId: lstId,
        listingTitle: clampText(params.listing.title, 160),
        brokerName,
        originalPriceUsd,
        negotiatedDiscountPct: clampedDisc,
        discountedPriceUsd,
        fixedFeeRate: GLOBAL_FIXED_BROKER_FEE_RATE,
        fixedBrokerFeeUsd,
        status,
        ...(params.paymentReference ? { paymentReference: clampText(params.paymentReference, 80) } : {}),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return {
      id: bargainId,
      buyerId: user.uid,
      listingId: lstId,
      listingTitle: params.listing.title,
      brokerName,
      originalPriceUsd,
      negotiatedDiscountPct: clampedDisc,
      discountedPriceUsd,
      fixedFeeRate: GLOBAL_FIXED_BROKER_FEE_RATE,
      fixedBrokerFeeUsd,
      status,
      paymentReference: params.paymentReference,
      createdAt: nowIso,
      updatedAt: nowIso,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `brokerBargains/${bargainId}`);
  }
}

// Keep unused imports clean
void addDoc;
void deleteDoc;
