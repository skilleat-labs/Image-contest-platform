import PocketBase from 'pocketbase';

// 브라우저: Same-Origin /pb 프록시 사용 (CORS 없음)
// 서버(SSR): 내부 URL 직접 사용
const pbUrl =
  typeof window !== 'undefined'
    ? `${window.location.origin}/pb`
    : process.env.PB_INTERNAL_URL || 'http://pocketbase:8090';

export const pb = new PocketBase(pbUrl);

// Types for our collections
export interface Contest {
  id: string;
  title: string;
  description: string;
  is_active: boolean;
  created: string;
  updated: string;
}

export interface ContestImage {
  id: string;
  contest_id: string;
  file: string;
  description: string;
  prompt?: string;
  status: 'pending' | 'approved' | 'rejected';
  uploader_initials: string;
  ip_hash: string;
  created: string;
  updated: string;
  // Computed / expanded
  voteCount?: number;
  userVoted?: boolean;
  collectionId?: string;
  collectionName?: string;
}

export interface Vote {
  id: string;
  image_id: string;
  initials: string;
  ip_hash: string;
  created: string;
}

/**
 * Build the full URL for an image file stored in PocketBase.
 * <img> tags are not subject to CORS, so we use the direct PocketBase URL
 * to bypass the Next.js proxy which truncates large files.
 */
export function getImageUrl(image: ContestImage, thumb?: string): string {
  if (!image.file) return '';
  const collectionId = image.collectionId || 'images';
  // Use direct PocketBase URL (NEXT_PUBLIC_PB_URL baked at build time)
  const base = process.env.NEXT_PUBLIC_PB_URL || '/pb';
  let url = `${base}/api/files/${collectionId}/${image.id}/${image.file}`;
  if (thumb) {
    url += `?thumb=${thumb}`;
  }
  return url;
}

/**
 * Fetch all approved images for a contest, with vote counts.
 */
export async function fetchContestImages(contestId: string): Promise<ContestImage[]> {
  const records = await pb.collection('images').getFullList<ContestImage>({
    filter: `contest_id = "${contestId}" && status = "approved"`,
    sort: '-created',
  });
  return records;
}

/**
 * Fetch vote counts for a list of image IDs.
 * Returns a map of imageId -> count.
 */
export async function fetchVoteCounts(imageIds: string[]): Promise<Record<string, number>> {
  if (imageIds.length === 0) return {};

  const counts: Record<string, number> = {};

  // Batch fetch in groups of 50 to avoid URL length limits
  const chunkSize = 50;
  for (let i = 0; i < imageIds.length; i += chunkSize) {
    const chunk = imageIds.slice(i, i + chunkSize);
    const filter = chunk.map((id) => `image_id = "${id}"`).join(' || ');

    const votes = await pb.collection('votes').getFullList<Vote>({
      filter,
      fields: 'image_id',
    });

    for (const vote of votes) {
      counts[vote.image_id] = (counts[vote.image_id] || 0) + 1;
    }
  }

  return counts;
}

/**
 * Check which images the current user (by ip_hash) has already voted for.
 * Returns { voted: Set<imageId>, voteIds: Record<imageId, voteRecordId> }
 */
export async function fetchUserVotes(
  imageIds: string[],
  ipHash: string
): Promise<{ voted: Set<string>; voteIds: Record<string, string> }> {
  if (imageIds.length === 0 || !ipHash) return { voted: new Set(), voteIds: {} };

  const chunk = imageIds.slice(0, 50);
  const filter =
    `ip_hash = "${ipHash}" && (` +
    chunk.map((id) => `image_id = "${id}"`).join(' || ') +
    ')';

  try {
    const votes = await pb.collection('votes').getFullList<Vote>({
      filter,
      fields: 'id,image_id',
    });
    const voted = new Set(votes.map((v) => v.image_id));
    const voteIds: Record<string, string> = {};
    votes.forEach((v) => { voteIds[v.image_id] = v.id; });
    return { voted, voteIds };
  } catch {
    return { voted: new Set(), voteIds: {} };
  }
}
