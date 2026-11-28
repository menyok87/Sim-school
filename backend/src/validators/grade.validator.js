import { z } from 'zod';

export const GRADE_TYPES = ['tugas', 'kuis', 'uh', 'uts', 'uas', 'praktik', 'proyek'];

const id = (label) => z.coerce.number({ error: `${label} harus berupa angka` }).int().positive(`${label} tidak valid`);
const type = z.enum(GRADE_TYPES, { error: `Jenis penilaian harus salah satu dari: ${GRADE_TYPES.join(', ')}` });
const title = z.string({ error: 'Judul penilaian wajib diisi' }).trim().min(2, 'Judul minimal 2 karakter').max(100, 'Judul maksimal 100 karakter');
const date = z.iso.date({ error: 'Format tanggal harus YYYY-MM-DD' });
const weight = z.coerce.number({ error: 'Bobot harus berupa angka' }).positive('Bobot harus lebih dari 0').max(100, 'Bobot maksimal 100');
const description = z.string().trim().max(500).optional().nullable();

// Nilai 0–100, maksimal 2 angka desimal (sesuai NUMERIC(5,2))
const score = z.number({ error: 'Nilai harus berupa angka' })
  .min(0, 'Nilai minimal 0').max(100, 'Nilai maksimal 100')
  .refine((v) => Math.abs(v * 100 - Math.round(v * 100)) < 1e-6, 'Maksimal 2 angka di belakang koma');

export const classSubjectQuery = z.object({ class_id: id('class_id'), subject_id: id('subject_id') });
export const recapQuery = classSubjectQuery.extend({ format: z.enum(['json', 'csv']).default('json') });

export const assessmentIdParams = z.object({ id: id('id') });
export const studentIdParams = z.object({ studentId: id('studentId') });

export const createAssessmentBody = z.object({
  class_id: id('class_id'),
  subject_id: id('subject_id'),
  type,
  title,
  description,
  assessed_at: date,
  weight: weight.optional(), // default: bobot bawaan per jenis
});

export const updateAssessmentBody = z.object({
  type: type.optional(),
  title: title.optional(),
  description,
  assessed_at: date.optional(),
  weight: weight.optional(),
}).refine((v) => Object.values(v).some((x) => x !== undefined), 'Tidak ada perubahan yang dikirim');

export const saveScoresBody = z.object({
  scores: z.array(z.object({
    student_id: id('student_id'),
    score: score.nullable(), // null = kosongkan nilai
    note: z.string().trim().max(255).optional().nullable(),
  })).min(1, 'Minimal satu nilai').max(200)
    .refine((arr) => new Set(arr.map((s) => s.student_id)).size === arr.length, 'Terdapat student_id yang duplikat'),
});
