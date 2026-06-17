'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import {
  pb,
  Contest,
  ContestImage,
  getImageUrl,
  fetchVoteCounts,
  fetchUserVotes,
} from '@/lib/pocketbase';

// ─── Initials modal ──────────────────────────────────────────────────────────
function InitialsModal({
  onConfirm,
}: {
  onConfirm: (initials: string) => void;
}) {
  const [value, setValue] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = value.trim().toUpperCase();
    if (trimmed.length < 2 || trimmed.length > 4) {
      setError('2~4자의 이니셜을 입력해 주세요 (예: AB, KMI)');
      return;
    }
    if (!/^[A-Z가-힣]+$/.test(trimmed)) {
      setError('영문 대문자 또는 한글만 입력 가능합니다');
      return;
    }
    onConfirm(trimmed);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm animate-fade-in">
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-8 w-full max-w-sm shadow-2xl animate-scale-in">
        <div className="text-4xl text-center mb-3">👋</div>
        <h2 className="text-2xl font-bold text-center mb-1">콘테스트 입장</h2>
        <p className="text-gray-400 text-sm text-center mb-6">
          이니셜을 입력하면 투표와 작품 업로드에 사용됩니다.
        </p>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <input
              type="text"
              maxLength={4}
              placeholder="이니셜 입력 (예: KIM, AB)"
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError('');
              }}
              className="input-field text-center text-2xl tracking-widest font-bold uppercase"
              autoFocus
            />
            {error && <p className="text-red-400 text-sm mt-1.5">{error}</p>}
          </div>
          <button type="submit" className="btn-primary w-full py-3 text-base">
            입장하기
          </button>
        </form>
      </div>
    </div>
  );
}

// ─── Image detail modal ───────────────────────────────────────────────────────
function ImageModal({
  image,
  rank,
  voteCount,
  userVoted,
  canVote,
  onClose,
  onVote,
}: {
  image: ContestImage;
  rank: number;
  voteCount: number;
  userVoted: boolean;
  canVote: boolean;
  onClose: () => void;
  onVote: (imageId: string) => void;
}) {
  const rankBadge =
    rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : `#${rank}`;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm animate-fade-in p-4"
      onClick={onClose}
    >
      <div
        className="bg-gray-900 border border-gray-800 rounded-2xl overflow-hidden max-w-4xl w-full shadow-2xl animate-scale-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Image */}
        <div className="relative bg-black flex items-center justify-center" style={{ maxHeight: '75vh' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={getImageUrl(image)}
            alt={image.description}
            className="w-full h-auto max-h-[75vh] object-contain"
          />
          <button
            onClick={onClose}
            className="absolute top-3 right-3 w-8 h-8 bg-black/60 hover:bg-black/80 rounded-full flex items-center justify-center text-gray-300 hover:text-white transition-colors"
          >
            ✕
          </button>
          <div className="absolute top-3 left-3 bg-black/60 rounded-full px-3 py-1 text-lg">
            {rankBadge}
          </div>
        </div>

        {/* Info */}
        <div className="p-6">
          <div className="flex items-start justify-between gap-4 mb-3">
            <div>
              <p className="font-semibold text-lg leading-snug">{image.description}</p>
              <p className="text-gray-500 text-sm mt-1">
                by{' '}
                <span className="text-purple-400 font-medium">
                  {image.uploader_initials}
                </span>
              </p>
            </div>
            <button
              onClick={() => canVote && onVote(image.id)}
              disabled={!canVote}
              title={!canVote ? '투표는 최대 2개까지 가능합니다' : undefined}
              className={`shrink-0 flex items-center gap-2 px-4 py-2 rounded-xl font-semibold transition-all duration-200 active:scale-95 ${
                userVoted
                  ? 'bg-red-900/40 text-red-400 border border-red-800 hover:bg-gray-800 hover:text-gray-300 hover:border-gray-700'
                  : canVote
                  ? 'bg-gray-800 hover:bg-red-900/40 hover:text-red-400 hover:border-red-800 border border-gray-700 text-gray-300'
                  : 'bg-gray-800/40 border border-gray-800 text-gray-600 cursor-not-allowed'
              }`}
            >
              <span className={userVoted ? 'animate-heart-pop' : ''}>❤️</span>
              <span>{voteCount}</span>
            </button>
          </div>

          {image.prompt && (
            <div className="bg-gray-800/60 rounded-xl p-4 mt-3">
              <p className="text-xs text-gray-500 font-medium uppercase tracking-wider mb-1.5">
                사용한 프롬프트
              </p>
              <p className="text-gray-300 text-sm leading-relaxed font-mono whitespace-pre-wrap">
                {image.prompt}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─── Edit modal ───────────────────────────────────────────────────────────────
function EditModal({
  image,
  onClose,
  onSaved,
}: {
  image: ContestImage;
  onClose: () => void;
  onSaved: (updated: ContestImage) => void;
}) {
  const [description, setDescription] = useState(image.description);
  const [prompt, setPrompt] = useState(image.prompt || '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!description.trim()) { setError('설명을 입력해 주세요.'); return; }
    setSaving(true);
    try {
      const updated = await pb.collection('images').update<ContestImage>(image.id, {
        description: description.trim(),
        prompt: prompt.trim(),
      });
      onSaved(updated);
      onClose();
    } catch {
      setError('저장에 실패했습니다. 다시 시도해 주세요.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4" onClick={onClose}>
      <div className="bg-gray-900 border border-gray-700 rounded-2xl p-6 w-full max-w-md shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <h2 className="text-xl font-bold mb-4">작품 수정</h2>
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-1">설명 <span className="text-red-400">*</span></label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              maxLength={200}
              rows={2}
              className="input-field resize-none"
              autoFocus
            />
            <p className="text-xs text-gray-600 text-right mt-1">{description.length}/200</p>
          </div>
          <div>
            <label className="block text-sm text-gray-400 mb-1">프롬프트 <span className="text-gray-600">(선택)</span></label>
            <textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={3}
              className="input-field resize-none text-sm"
              placeholder="사용한 최종 프롬프트"
            />
          </div>
          {error && <p className="text-red-400 text-sm">{error}</p>}
          <div className="flex gap-3 pt-1">
            <button type="button" onClick={onClose} className="btn-secondary flex-1">취소</button>
            <button type="submit" disabled={saving} className="btn-primary flex-1">
              {saving ? '저장 중...' : '저장'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ─── Image card ───────────────────────────────────────────────────────────────
function ImageCard({
  image,
  rank,
  voteCount,
  userVoted,
  canVote,
  isOwner,
  onVote,
  onClick,
  onEdit,
  onDelete,
}: {
  image: ContestImage;
  rank: number;
  voteCount: number;
  userVoted: boolean;
  canVote: boolean;
  isOwner: boolean;
  onVote: (imageId: string) => void;
  onClick: () => void;
  onEdit: (image: ContestImage) => void;
  onDelete: (imageId: string) => void;
}) {
  const rankIcon =
    rank === 1 ? '🥇' : rank === 2 ? '🥈' : rank === 3 ? '🥉' : null;

  return (
    <div className="bg-gray-900 border border-gray-800 rounded-2xl hover:border-gray-700 transition-all duration-200 group flex flex-col overflow-hidden">
      {/* Thumbnail — natural aspect ratio */}
      <div className="relative cursor-pointer" onClick={onClick}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={getImageUrl(image)}
          alt={image.description}
          className="w-full h-auto block rounded-t-2xl"
          loading="lazy"
        />
        {/* Rank badge */}
        {rankIcon ? (
          <div className="absolute top-2 left-2 text-2xl drop-shadow-lg">{rankIcon}</div>
        ) : (
          <div className="absolute top-2 left-2 bg-black/60 text-gray-300 text-xs font-bold px-2 py-1 rounded-full">
            #{rank}
          </div>
        )}
        {/* Owner buttons overlay */}
        {isOwner && (
          <div className="absolute top-2 right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
            <button
              onClick={(e) => { e.stopPropagation(); onEdit(image); }}
              className="w-7 h-7 bg-black/70 hover:bg-blue-700 rounded-full flex items-center justify-center text-xs transition-colors"
              title="수정"
            >✏️</button>
            <button
              onClick={(e) => { e.stopPropagation(); onDelete(image.id); }}
              className="w-7 h-7 bg-black/70 hover:bg-red-700 rounded-full flex items-center justify-center text-xs transition-colors"
              title="삭제"
            >🗑️</button>
          </div>
        )}
      </div>

      {/* Card footer */}
      <div className="p-4 flex flex-col gap-2">
        <p className="text-sm font-medium text-gray-200 line-clamp-2 leading-snug flex-1">
          {image.description}
        </p>
        <div className="flex items-center justify-between mt-auto">
          <span className="text-xs text-gray-500">
            by <span className="text-purple-400 font-medium">{image.uploader_initials}</span>
            {isOwner && <span className="text-gray-600 ml-1">(나)</span>}
          </span>
          <button
            onClick={(e) => { e.stopPropagation(); if (canVote) onVote(image.id); }}
            disabled={!canVote}
            title={!canVote ? '투표는 최대 2개까지 가능합니다' : undefined}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-sm font-semibold transition-all duration-200 active:scale-95 ${
              userVoted
                ? 'bg-red-900/30 text-red-400 border border-red-900 hover:bg-gray-800 hover:text-gray-400 hover:border-gray-700'
                : canVote
                ? 'bg-gray-800 hover:bg-red-900/40 hover:text-red-400 hover:border-red-800 border border-gray-700 text-gray-400'
                : 'bg-gray-800/40 border border-gray-800 text-gray-600 cursor-not-allowed'
            }`}
          >
            <span>❤️</span>
            <span>{voteCount}</span>
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main page ────────────────────────────────────────────────────────────────
export default function ContestPage({ params }: { params: { id: string } }) {
  const contestId = params.id;

  const [contest, setContest] = useState<Contest | null>(null);
  const [images, setImages] = useState<ContestImage[]>([]);
  const [voteCounts, setVoteCounts] = useState<Record<string, number>>({});
  const [userVotes, setUserVotes] = useState<Set<string>>(new Set());
  const [userVoteIds, setUserVoteIds] = useState<Record<string, string>>({}); // imageId -> voteRecordId
  const [initials, setInitials] = useState<string | null>(null);
  const [ipHash, setIpHash] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalItems, setTotalItems] = useState(0);
  const PER_PAGE = 30;
  const [selectedImage, setSelectedImage] = useState<ContestImage | null>(null);
  const [votingImageId, setVotingImageId] = useState<string | null>(null);
  const [showInitialsModal, setShowInitialsModal] = useState(false);
  const [editingImage, setEditingImage] = useState<ContestImage | null>(null);

  // Load initials from localStorage
  useEffect(() => {
    const stored = localStorage.getItem(`kmi_initials_${contestId}`);
    if (stored) {
      setInitials(stored);
    } else {
      setShowInitialsModal(true);
    }
  }, [contestId]);

  // Fetch IP hash
  useEffect(() => {
    fetch('/api/ip')
      .then((r) => r.json())
      .then((d) => setIpHash(d.hash || ''))
      .catch(() => setIpHash('anonymous'));
  }, []);

  const handleInitialsConfirm = (val: string) => {
    localStorage.setItem(`kmi_initials_${contestId}`, val);
    setInitials(val);
    setShowInitialsModal(false);
  };

  // Load contest + images
  const loadData = useCallback(async (page = 1) => {
    if (!contestId) return;
    setLoading(true);
    setError(null);
    try {
      const [contestData, result] = await Promise.all([
        pb.collection('contests').getOne<Contest>(contestId),
        pb.collection('images').getList<ContestImage>(page, 30, {
          filter: `contest_id = "${contestId}" && status = "approved"`,
          sort: '-created',
        }),
      ]);
      setContest(contestData);
      setImages(result.items);
      setTotalPages(result.totalPages);
      setTotalItems(result.totalItems);
      setCurrentPage(page);
    } catch (err) {
      console.error(err);
      setError('데이터를 불러오는 데 실패했습니다.');
    } finally {
      setLoading(false);
    }
  }, [contestId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Load vote counts + user votes when images/ipHash change
  useEffect(() => {
    if (images.length === 0) return;
    const ids = images.map((img) => img.id);
    fetchVoteCounts(ids).then(setVoteCounts);
    if (ipHash) {
      fetchUserVotes(ids, ipHash).then(({ voted, voteIds }) => {
        setUserVotes(voted);
        setUserVoteIds(voteIds);
      });
    }
  }, [images, ipHash]);

  // Sort by vote count desc
  const sortedImages = [...images].sort(
    (a, b) => (voteCounts[b.id] || 0) - (voteCounts[a.id] || 0)
  );

  const MAX_VOTES = 2;
  const votesUsed = userVotes.size;
  const votesLeft = MAX_VOTES - votesUsed;

  const handleVote = async (imageId: string) => {
    if (!initials) {
      setShowInitialsModal(true);
      return;
    }
    // 투표 추가 시 한도 초과 방지 (취소는 항상 허용)
    const alreadyVotedThis = userVotes.has(imageId);
    if (!alreadyVotedThis && votesUsed >= MAX_VOTES) return;
    if (votingImageId) return;

    setVotingImageId(imageId);
    const alreadyVoted = userVotes.has(imageId);

    // Optimistic update
    setVoteCounts((prev) => ({
      ...prev,
      [imageId]: Math.max((prev[imageId] || 0) + (alreadyVoted ? -1 : 1), 0),
    }));
    setUserVotes((prev) => {
      const next = new Set(prev);
      alreadyVoted ? next.delete(imageId) : next.add(imageId);
      return next;
    });

    try {
      if (alreadyVoted) {
        // 투표 취소
        const voteId = userVoteIds[imageId];
        if (voteId) {
          await pb.collection('votes').delete(voteId);
          setUserVoteIds((prev) => { const n = { ...prev }; delete n[imageId]; return n; });
        }
      } else {
        // 투표
        const record = await pb.collection('votes').create({
          image_id: imageId,
          initials,
          ip_hash: ipHash,
        });
        setUserVoteIds((prev) => ({ ...prev, [imageId]: record.id }));
      }
    } catch (err: unknown) {
      // Rollback
      setVoteCounts((prev) => ({
        ...prev,
        [imageId]: Math.max((prev[imageId] || 0) + (alreadyVoted ? 1 : -1), 0),
      }));
      setUserVotes((prev) => {
        const next = new Set(prev);
        alreadyVoted ? next.add(imageId) : next.delete(imageId);
        return next;
      });
      console.error(err);
    } finally {
      setVotingImageId(null);
    }
  };

  const handleDelete = async (imageId: string) => {
    if (!confirm('정말 삭제하시겠습니까?')) return;
    try {
      await pb.collection('images').delete(imageId);
      setImages((prev) => prev.filter((img) => img.id !== imageId));
      setTotalItems((prev) => prev - 1);
      if (selectedImage?.id === imageId) setSelectedImage(null);
    } catch {
      alert('삭제에 실패했습니다.');
    }
  };

  const handleEdited = (updated: ContestImage) => {
    setImages((prev) => prev.map((img) => img.id === updated.id ? updated : img));
    if (selectedImage?.id === updated.id) setSelectedImage(updated);
  };

  const handleLogout = () => {
    if (!confirm('이니셜을 초기화하면 투표 기록은 유지되지만 새 이니셜로 입장해야 합니다. 계속하시겠습니까?')) return;
    localStorage.removeItem(`kmi_initials_${contestId}`);
    setInitials(null);
    setShowInitialsModal(true);
  };

  if (loading) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-12">
        <div className="h-12 bg-gray-800 rounded-xl w-64 animate-pulse mb-8" />
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-5">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="card animate-pulse">
              <div className="aspect-square bg-gray-800" />
              <div className="p-4 space-y-2">
                <div className="h-4 bg-gray-800 rounded w-full" />
                <div className="h-4 bg-gray-800 rounded w-2/3" />
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="max-w-6xl mx-auto px-4 py-16 text-center">
        <div className="text-5xl mb-4">⚠️</div>
        <p className="text-red-400 text-lg mb-6">{error}</p>
        <button onClick={() => loadData(1)} className="btn-secondary">
          다시 시도
        </button>
      </div>
    );
  }

  return (
    <>
      {showInitialsModal && <InitialsModal onConfirm={handleInitialsConfirm} />}
      {editingImage && (
        <EditModal
          image={editingImage}
          onClose={() => setEditingImage(null)}
          onSaved={handleEdited}
        />
      )}

      {selectedImage && (
        <ImageModal
          image={selectedImage}
          rank={sortedImages.findIndex((img) => img.id === selectedImage.id) + 1}
          voteCount={voteCounts[selectedImage.id] || 0}
          userVoted={userVotes.has(selectedImage.id)}
          canVote={userVotes.has(selectedImage.id) || votesLeft > 0}
          onClose={() => setSelectedImage(null)}
          onVote={handleVote}
        />
      )}

      <div className="max-w-6xl mx-auto px-4 py-10">
        {/* Contest header */}
        <div className="mb-8">
          <div className="flex flex-wrap items-center gap-3 mb-2">
            <Link href="/" className="text-gray-500 hover:text-gray-300 text-sm transition-colors">
              ← 목록으로
            </Link>
            {contest?.is_active ? (
              <span className="bg-green-900/50 text-green-400 border border-green-800 text-xs px-2.5 py-0.5 rounded-full">
                진행 중
              </span>
            ) : (
              <span className="bg-gray-800 text-gray-500 text-xs px-2.5 py-0.5 rounded-full">
                종료
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="text-3xl font-extrabold text-gradient mb-1">
                {contest?.title}
              </h1>
              {contest?.description && (
                <p className="text-gray-400">{contest.description}</p>
              )}
            </div>
            <div className="flex items-center gap-3">
              {initials && (
                <div className="flex items-center gap-2">
                  <span className="text-sm text-gray-500">
                    이니셜: <span className="text-purple-400 font-bold">{initials}</span>
                  </span>
                  <button
                    onClick={handleLogout}
                    className="text-xs text-gray-600 hover:text-gray-400 border border-gray-700 hover:border-gray-500 px-2 py-1 rounded-lg transition-colors"
                    title="이니셜 초기화"
                  >
                    로그아웃
                  </button>
                </div>
              )}
              <Link
                href={`/contests/${contestId}/upload`}
                className="btn-primary"
              >
                + 작품 업로드
              </Link>
            </div>
          </div>
        </div>

        {/* Gallery */}
        {sortedImages.length === 0 ? (
          <div className="text-center py-20">
            <div className="text-6xl mb-5">🖼️</div>
            <h2 className="text-2xl font-bold text-gray-300 mb-2">
              아직 승인된 작품이 없습니다
            </h2>
            <p className="text-gray-500 mb-8">
              첫 번째 작품을 업로드해 보세요!
            </p>
            <Link href={`/contests/${contestId}/upload`} className="btn-primary">
              + 작품 업로드
            </Link>
          </div>
        ) : (
          <>
            <div className="flex items-center justify-between mb-5">
              <p className="text-gray-500 text-sm">
                총 {totalItems}개의 작품 · 투표 수 순으로 정렬됨
              </p>
              {initials && (
                <div className="flex items-center gap-1.5 text-sm">
                  <span className="text-gray-500">내 투표:</span>
                  {[...Array(MAX_VOTES)].map((_, i) => (
                    <span key={i} className={i < votesUsed ? 'text-red-400' : 'text-gray-700'}>❤️</span>
                  ))}
                  <span className={votesLeft === 0 ? 'text-red-400 font-medium' : 'text-gray-400'}>
                    {votesLeft === 0 ? '모두 사용함' : `${votesLeft}개 남음`}
                  </span>
                </div>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 items-start">
              {sortedImages.map((image, index) => (
                <ImageCard
                  key={image.id}
                  image={image}
                  rank={(currentPage - 1) * PER_PAGE + index + 1}
                  voteCount={voteCounts[image.id] || 0}
                  userVoted={userVotes.has(image.id)}
                  canVote={userVotes.has(image.id) || votesLeft > 0}
                  isOwner={!!initials && image.uploader_initials === initials && image.ip_hash === ipHash}
                  onVote={handleVote}
                  onClick={() => setSelectedImage(image)}
                  onEdit={setEditingImage}
                  onDelete={handleDelete}
                />
              ))}
            </div>

            {/* Pagination */}
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-2 mt-10">
                <button
                  onClick={() => { loadData(currentPage - 1); window.scrollTo(0, 0); }}
                  disabled={currentPage === 1}
                  className="px-4 py-2 rounded-lg border border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  ← 이전
                </button>
                {Array.from({ length: totalPages }, (_, i) => i + 1).map((p) => (
                  <button
                    key={p}
                    onClick={() => { loadData(p); window.scrollTo(0, 0); }}
                    className={`w-9 h-9 rounded-lg text-sm font-semibold transition-colors ${
                      p === currentPage
                        ? 'bg-purple-600 text-white border border-purple-500'
                        : 'border border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200'
                    }`}
                  >
                    {p}
                  </button>
                ))}
                <button
                  onClick={() => { loadData(currentPage + 1); window.scrollTo(0, 0); }}
                  disabled={currentPage === totalPages}
                  className="px-4 py-2 rounded-lg border border-gray-700 text-gray-400 hover:border-gray-500 hover:text-gray-200 disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  다음 →
                </button>
              </div>
            )}
          </>
        )}
      </div>
    </>
  );
}
