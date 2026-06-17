'use client';
import { useEffect } from 'react';

export default function AdminRedirect() {
  useEffect(() => {
    const pbUrl = process.env.NEXT_PUBLIC_PB_URL || 'http://localhost:8090';
    window.location.href = `${pbUrl}/_/`;
  }, []);

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: '100vh' }}>
      <p>관리자 페이지로 이동 중...</p>
    </div>
  );
}
