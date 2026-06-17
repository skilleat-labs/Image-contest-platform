'use client';

import { useEffect, useState, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import { pb } from '@/lib/pocketbase';

const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_DIMENSION = 1920; // px — compress if larger
const JPEG_QUALITY = 0.85;

/**
 * Compress image client-side via Canvas before upload.
 * Shrinks dimensions to MAX_DIMENSION and converts to JPEG.
 */
function compressImage(file: File): Promise<File> {
  return new Promise((resolve) => {
    const img = new window.Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      let { width, height } = img;
      if (width <= MAX_DIMENSION && height <= MAX_DIMENSION && file.type === 'image/jpeg') {
        resolve(file); // already small enough
        return;
      }
      if (width > MAX_DIMENSION || height > MAX_DIMENSION) {
        const ratio = Math.min(MAX_DIMENSION / width, MAX_DIMENSION / height);
        width = Math.round(width * ratio);
        height = Math.round(height * ratio);
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0, width, height);
      canvas.toBlob(
        (blob) => {
          if (!blob) { resolve(file); return; }
          resolve(new File([blob], file.name.replace(/\.[^.]+$/, '.jpg'), { type: 'image/jpeg' }));
        },
        'image/jpeg',
        JPEG_QUALITY
      );
    };
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file); };
    img.src = url;
  });
}

export default function UploadPage({ params }: { params: { id: string } }) {
  const contestId = params.id;
  const router = useRouter();

  const [initials, setInitials] = useState<string | null>(null);
  const [ipHash, setIpHash] = useState<string>('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [prompt, setPrompt] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Check initials; redirect if missing
  useEffect(() => {
    const stored = localStorage.getItem(`kmi_initials_${contestId}`);
    if (!stored) {
      router.replace(`/contests/${contestId}`);
      return;
    }
    setInitials(stored);
  }, [contestId, router]);

  // Fetch IP hash
  useEffect(() => {
    fetch('/api/ip')
      .then((r) => r.json())
      .then((d) => setIpHash(d.hash || ''))
      .catch(() => setIpHash('anonymous'));
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    setFileError(null);

    if (!selected) {
      setFile(null);
      setPreview(null);
      return;
    }

    if (!ALLOWED_TYPES.includes(selected.type)) {
      setFileError('JPG, PNG, WEBP 형식의 이미지만 업로드 가능합니다.');
      setFile(null);
      setPreview(null);
      return;
    }

    if (selected.size > MAX_FILE_SIZE) {
      setFileError('파일 크기는 10MB 이하여야 합니다.');
      setFile(null);
      setPreview(null);
      return;
    }

    setFile(selected);
    const objectUrl = URL.createObjectURL(selected);
    setPreview(objectUrl);
  };

  // Cleanup preview URL on unmount
  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = e.dataTransfer.files?.[0];
    if (!dropped) return;

    // Simulate file input change
    const dt = new DataTransfer();
    dt.items.add(dropped);
    if (fileInputRef.current) {
      fileInputRef.current.files = dt.files;
      fileInputRef.current.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!file) {
      setFileError('이미지 파일을 선택해 주세요.');
      return;
    }
    if (!description.trim()) {
      setError('작품 설명을 입력해 주세요.');
      return;
    }
    if (!initials) {
      router.replace(`/contests/${contestId}`);
      return;
    }

    setSubmitting(true);

    try {
      const compressed = await compressImage(file);
      const formData = new FormData();
      formData.append('contest_id', contestId);
      formData.append('file', compressed);
      formData.append('description', description.trim());
      if (prompt.trim()) {
        formData.append('prompt', prompt.trim());
      }
      formData.append('uploader_initials', initials);
      formData.append('ip_hash', ipHash);

      await pb.collection('images').create(formData);
      setSuccess(true);
    } catch (err: unknown) {
      console.error(err);
      const message = err instanceof Error ? err.message : String(err);
      setError(`업로드에 실패했습니다: ${message}`);
    } finally {
      setSubmitting(false);
    }
  };

  if (success) {
    return (
      <div className="max-w-lg mx-auto px-4 py-20 text-center animate-fade-in">
        <div className="text-6xl mb-5">🎉</div>
        <h2 className="text-2xl font-bold mb-2">업로드 완료!</h2>
        <p className="text-gray-400 mb-8 leading-relaxed">
          갤러리에서 바로 확인할 수 있습니다.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => {
              setSuccess(false);
              setFile(null);
              setPreview(null);
              setDescription('');
              setPrompt('');
              setError(null);
              setFileError(null);
            }}
            className="btn-secondary"
          >
            다른 작품 업로드
          </button>
          <button
            onClick={() => router.push(`/contests/${contestId}`)}
            className="btn-primary"
          >
            갤러리 보기 →
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 py-10">
      {/* Header */}
      <div className="mb-8">
        <button
          onClick={() => router.back()}
          className="text-gray-500 hover:text-gray-300 text-sm transition-colors mb-3 block"
        >
          ← 갤러리로 돌아가기
        </button>
        <h1 className="text-3xl font-extrabold text-gradient">작품 업로드</h1>
        <p className="text-gray-400 mt-1">
          AI로 생성한 이미지를 업로드하고 콘테스트에 참여하세요.
        </p>
        {initials && (
          <p className="text-sm text-gray-500 mt-1">
            참가자:{' '}
            <span className="text-purple-400 font-bold">{initials}</span>
          </p>
        )}
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* File upload */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            이미지 파일{' '}
            <span className="text-red-400">*</span>
            <span className="text-gray-600 font-normal ml-2">
              (JPG / PNG / WEBP, 최대 10MB)
            </span>
          </label>

          <div
            onDrop={handleDrop}
            onDragOver={(e) => e.preventDefault()}
            onClick={() => fileInputRef.current?.click()}
            className={`relative border-2 border-dashed rounded-2xl transition-all duration-200 cursor-pointer overflow-hidden
              ${
                preview
                  ? 'border-purple-600'
                  : 'border-gray-700 hover:border-gray-600'
              }`}
          >
            {preview ? (
              <div className="relative aspect-video">
                <Image
                  src={preview}
                  alt="Preview"
                  fill
                  className="object-contain bg-black"
                />
                <div className="absolute inset-0 bg-black/40 opacity-0 hover:opacity-100 flex items-center justify-center transition-opacity">
                  <p className="text-white font-medium">클릭하여 변경</p>
                </div>
              </div>
            ) : (
              <div className="py-14 flex flex-col items-center gap-3 text-gray-500">
                <div className="text-5xl">📁</div>
                <p className="font-medium">클릭하거나 파일을 드래그하세요</p>
                <p className="text-sm">JPG, PNG, WEBP · 최대 10MB</p>
              </div>
            )}
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={handleFileChange}
            className="hidden"
          />

          {fileError && (
            <p className="text-red-400 text-sm mt-1.5">{fileError}</p>
          )}
        </div>

        {/* Description */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            작품 설명{' '}
            <span className="text-red-400">*</span>
            <span className="text-gray-600 font-normal ml-2">(최대 200자)</span>
          </label>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            maxLength={200}
            rows={3}
            placeholder="작품에 대한 한 줄 설명을 입력하세요"
            className="input-field resize-none"
            required
          />
          <div className="flex justify-end mt-1">
            <span
              className={`text-xs ${
                description.length > 180 ? 'text-red-400' : 'text-gray-600'
              }`}
            >
              {description.length} / 200
            </span>
          </div>
        </div>

        {/* Prompt */}
        <div>
          <label className="block text-sm font-medium text-gray-300 mb-2">
            사용한 프롬프트{' '}
            <span className="text-gray-600 font-normal">(선택사항)</span>
          </label>
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            rows={5}
            placeholder="사용한 최종 프롬프트 (선택사항)"
            className="input-field resize-none font-mono text-sm"
          />
        </div>

        {error && (
          <div className="bg-red-900/30 border border-red-800 rounded-xl px-4 py-3 text-red-400 text-sm">
            {error}
          </div>
        )}

        {/* Notice */}
        <div className="bg-gray-800/60 border border-gray-700 rounded-xl px-4 py-3 text-sm text-gray-400 flex items-start gap-2">
          <span className="shrink-0">ℹ️</span>
          <span>
            업로드한 작품은 <strong className="text-gray-300">관리자 승인 후</strong> 갤러리에
            표시됩니다. 심사 기준에 맞지 않는 이미지는 반려될 수 있습니다.
          </span>
        </div>

        {/* Submit */}
        <div className="flex flex-col sm:flex-row gap-3">
          <button
            type="button"
            onClick={() => router.back()}
            className="btn-secondary flex-1 order-2 sm:order-1"
          >
            취소
          </button>
          <button
            type="submit"
            disabled={submitting || !file || !description.trim()}
            className="btn-primary flex-1 order-1 sm:order-2 py-3 text-base"
          >
            {submitting ? (
              <span className="flex items-center justify-center gap-2">
                <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                업로드 중...
              </span>
            ) : (
              '작품 제출하기'
            )}
          </button>
        </div>
      </form>
    </div>
  );
}
