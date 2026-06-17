'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { pb, Contest } from '@/lib/pocketbase';

function ContestCard({ contest }: { contest: Contest }) {
  const formattedDate = new Date(contest.created).toLocaleDateString('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });

  return (
    <div className="card group hover:scale-[1.02] transition-transform duration-200">
      {/* Gradient accent bar */}
      <div className="h-1.5 bg-gradient-to-r from-purple-500 to-pink-500" />
      <div className="p-6">
        <div className="flex items-start justify-between gap-3 mb-3">
          <h2 className="text-xl font-bold text-gray-100 group-hover:text-gradient transition-all line-clamp-2">
            {contest.title}
          </h2>
          {contest.is_active ? (
            <span className="shrink-0 bg-green-900/50 text-green-400 border border-green-800 text-xs px-2.5 py-1 rounded-full font-medium">
              진행 중
            </span>
          ) : (
            <span className="shrink-0 bg-gray-800 text-gray-500 text-xs px-2.5 py-1 rounded-full">
              종료
            </span>
          )}
        </div>

        {contest.description && (
          <p className="text-gray-400 text-sm line-clamp-3 mb-4 leading-relaxed">
            {contest.description}
          </p>
        )}

        <div className="flex items-center justify-between mt-auto pt-3 border-t border-gray-800">
          <span className="text-xs text-gray-600">{formattedDate}</span>
          <Link
            href={`/contests/${contest.id}`}
            className="btn-primary text-sm py-1.5 px-4"
          >
            입장하기 →
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function HomePage() {
  const [contests, setContests] = useState<Contest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function loadContests() {
      try {
        const records = await pb.collection('contests').getFullList<Contest>({
          filter: 'is_active = true',
          sort: '-created',
        });
        setContests(records);
      } catch (err) {
        console.error('Failed to load contests:', err);
        setError('콘테스트 목록을 불러오는 데 실패했습니다. 잠시 후 다시 시도해 주세요.');
      } finally {
        setLoading(false);
      }
    }
    loadContests();
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 py-12">
      {/* Hero */}
      <div className="text-center mb-14">
        <div className="inline-flex items-center gap-2 bg-purple-900/30 border border-purple-800/50 rounded-full px-4 py-1.5 text-sm text-purple-300 mb-5">
          <span className="w-2 h-2 bg-purple-400 rounded-full animate-pulse" />
          AI 이미지 콘테스트 플랫폼
        </div>
        <h1 className="text-4xl md:text-5xl font-extrabold mb-4 leading-tight">
          <span className="text-gradient">AI로 만든 작품</span>을<br />
          세상과 나눠보세요
        </h1>
        <p className="text-gray-400 text-lg max-w-xl mx-auto leading-relaxed">
          직접 생성한 AI 이미지를 업로드하고, 다른 사람들의 작품에 투표하세요.
          가장 많은 공감을 받은 작품이 1위에 오릅니다.
        </p>
      </div>

      {/* Contest list */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="card animate-pulse">
              <div className="h-1.5 bg-gray-800" />
              <div className="p-6 space-y-3">
                <div className="h-5 bg-gray-800 rounded-lg w-3/4" />
                <div className="h-4 bg-gray-800 rounded-lg w-full" />
                <div className="h-4 bg-gray-800 rounded-lg w-2/3" />
                <div className="h-8 bg-gray-800 rounded-xl w-1/3 mt-6 ml-auto" />
              </div>
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="text-center py-16">
          <div className="text-5xl mb-4">⚠️</div>
          <p className="text-red-400 text-lg">{error}</p>
          <button
            onClick={() => window.location.reload()}
            className="btn-secondary mt-6"
          >
            다시 시도
          </button>
        </div>
      ) : contests.length === 0 ? (
        <div className="text-center py-20">
          <div className="text-6xl mb-5">🎨</div>
          <h2 className="text-2xl font-bold text-gray-300 mb-2">진행 중인 콘테스트가 없습니다</h2>
          <p className="text-gray-500">관리자가 새 콘테스트를 개설하면 여기에 표시됩니다.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {contests.map((contest) => (
            <ContestCard key={contest.id} contest={contest} />
          ))}
        </div>
      )}
    </div>
  );
}
