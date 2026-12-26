import type { Gender } from '../shared/dates';
import type { PhotoTone } from '../shared/validation';

export interface PublicMemorialData {
  slug: string;
  name: string;
  title: string;
  gender: Gender;
  birthDate: string | null;
  deathDate: string;
  hijriOffset: number;
  photoUrl: string | null;
  photoTone: PhotoTone;
  audioEnabled: boolean;
  memories: Array<{
    id: string;
    authorName: string;
    relationTag: string;
    body: string;
    createdAt: string;
  }>;
}

/**
 * 100% fictional demo identity — zero real person name, photo, or connection to any sample file.
 */
export const FICTIONAL_DEMO_MEMORIAL: PublicMemorialData = {
  slug: 'demo',
  name: 'الحاج عبد الرحمن حسن سالم',
  title: 'نموذج افتراضي لمعاينة شكل الصفحة فقط',
  gender: 'male',
  birthDate: '1952-04-12',
  deathDate: '2024-11-18',
  hijriOffset: 0,
  photoUrl: null,
  photoTone: 'natural',
  audioEnabled: false,
  memories: [
    {
      id: 'demo-mem-1',
      authorName: 'محمود فؤاد',
      relationTag: 'جاره',
      body: 'كان حريصاً على السؤال عن الجيران وإفشاء السلام، ربنا يغفر له ويسكنه فسيح جناته.',
      createdAt: '2024-12-05T10:00:00Z',
    },
    {
      id: 'demo-mem-2',
      authorName: 'فاعل خير',
      relationTag: 'صديقه',
      body: 'اللهم أنِر قبره واجعل عمله الصالح شفيعاً له يوم يلقاك.',
      createdAt: '2025-02-14T10:00:00Z',
    },
  ],
};

export const FICTIONAL_DEMO_PENDING = [
  {
    id: 'demo-pend-1',
    authorName: 'سمير عبد العزيز',
    relationTag: 'زميله في العمل',
    body: 'رحمه الله كان مثالاً للأمانة والذوق في التعامل مع الجميع.',
    status: 'pending' as const,
    createdAt: '2026-11-20T10:00:00Z',
  },
];
