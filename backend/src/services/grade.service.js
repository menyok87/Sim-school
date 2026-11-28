/**
 * Grade Service — penilaian, input nilai, rekap kelas, rapor siswa.
 *
 * Hak akses:
 *  - Guru  : hanya kelas + mapel yang ia ampu menurut jadwal tahun ajaran aktif
 *            (termasuk penilaian yang dibuat guru lain pada kelas+mapel yang sama,
 *            mis. team teaching).
 *  - Admin : semua.
 *  - Siswa : rapornya sendiri. Orang tua: rapor anaknya. Guru/admin: semua siswa.
 */
import logger from '../utils/logger.js';
import ApiError from '../utils/ApiError.js';
import { withTransaction } from '../config/database.js';
import { todayInSchoolTz } from '../utils/date.js';
import {
  DEFAULT_WEIGHTS, TYPE_LABELS, predicate, scoreStats, weightedAverage,
} from '../utils/grading.js';
import * as AssessmentModel from '../models/assessment.model.js';
import * as StudentModel from '../models/student.model.js';

async function assertCanTeach(user, classId, subjectId) {
  if (user.role === 'admin') return;
  if (user.role === 'guru' && await AssessmentModel.isTeaching(user.id, classId, subjectId)) return;
  throw ApiError.forbidden('Anda hanya dapat mengelola nilai pada kelas dan mapel yang Anda ampu');
}

async function getAssessmentOrFail(user, id) {
  const assessment = await AssessmentModel.findById(id);
  if (!assessment) throw ApiError.notFound('Penilaian tidak ditemukan');
  await assertCanTeach(user, assessment.class_id, assessment.subject_id);
  return assessment;
}

const presentAssessment = (a) => ({ ...a, type_label: TYPE_LABELS[a.type] });

// ----------------------------------------------------------------------------
// Guru / admin
// ----------------------------------------------------------------------------

/** Kelas + mapel yang bisa dinilai user ini */
export async function listTeaching(user) {
  const items = await AssessmentModel.findTeachingAssignments(user.role === 'admin' ? null : user.id);
  return { items, default_weights: DEFAULT_WEIGHTS, type_labels: TYPE_LABELS };
}

export async function listAssessments(user, { class_id: classId, subject_id: subjectId }) {
  await assertCanTeach(user, classId, subjectId);
  const info = await AssessmentModel.findClassSubject(classId, subjectId);
  if (!info) throw ApiError.notFound('Kelas atau mata pelajaran tidak ditemukan');
  const items = await AssessmentModel.list(classId, subjectId);
  const students = await AssessmentModel.findClassStudents(classId);
  return { ...info, total_students: students.length, items: items.map(presentAssessment) };
}

export async function createAssessment(user, body) {
  await assertCanTeach(user, body.class_id, body.subject_id);
  if (body.assessed_at > todayInSchoolTz()) {
    throw ApiError.unprocessable('Tanggal penilaian tidak boleh di masa depan');
  }
  const info = await AssessmentModel.findClassSubject(body.class_id, body.subject_id);
  if (!info?.academic_year_id) throw ApiError.unprocessable('Belum ada tahun ajaran aktif');

  const id = await AssessmentModel.create({
    classId: body.class_id,
    subjectId: body.subject_id,
    teacherId: await AssessmentModel.findTeacherIdForClassSubject(body.class_id, body.subject_id, user.id),
    createdBy: user.id,
    type: body.type,
    title: body.title,
    description: body.description,
    assessedAt: body.assessed_at,
    weight: body.weight ?? DEFAULT_WEIGHTS[body.type],
  });
  logger.info('Penilaian dibuat', { assessmentId: id, userId: user.id, classId: body.class_id, subjectId: body.subject_id });
  return getAssessment(user, id);
}

export async function updateAssessment(user, id, patch) {
  await getAssessmentOrFail(user, id);
  if (patch.assessed_at && patch.assessed_at > todayInSchoolTz()) {
    throw ApiError.unprocessable('Tanggal penilaian tidak boleh di masa depan');
  }
  await AssessmentModel.update(id, patch);
  return getAssessment(user, id);
}

export async function deleteAssessment(user, id) {
  const a = await getAssessmentOrFail(user, id);
  await AssessmentModel.remove(id);
  logger.info('Penilaian dihapus', { assessmentId: id, userId: user.id, title: a.title });
}

/** Penilaian + lembar nilai seluruh siswa kelas + statistik */
export async function getAssessment(user, id) {
  const a = await getAssessmentOrFail(user, id);
  const items = await AssessmentModel.findSheet(id, a.class_id);
  return {
    assessment: presentAssessment(a),
    stats: { total_students: items.length, ...scoreStats(items.map((i) => i.score), a.kkm) },
    items,
  };
}

/**
 * Simpan nilai. score = null berarti kosongkan (hapus) nilai siswa tsb.
 * Hanya siswa anggota kelas penilaian yang diterima.
 */
export async function saveScores(user, id, { scores }) {
  const a = await getAssessmentOrFail(user, id);

  const classStudentIds = new Set((await AssessmentModel.findClassStudents(a.class_id)).map((s) => s.student_id));
  const invalid = scores.filter((s) => !classStudentIds.has(s.student_id)).map((s) => s.student_id);
  if (invalid.length) {
    throw ApiError.unprocessable(`Terdapat siswa yang bukan anggota kelas ${a.class_name}`, { invalid_student_ids: invalid });
  }

  const toUpsert = scores.filter((s) => s.score !== null);
  const toDelete = scores.filter((s) => s.score === null).map((s) => s.student_id);

  const result = await withTransaction(async (tx) => ({
    saved: await AssessmentModel.upsertScores(id, toUpsert, tx),
    cleared: await AssessmentModel.deleteScores(id, toDelete, tx),
  }));
  logger.info('Nilai disimpan', { assessmentId: id, userId: user.id, ...result });
  return { ...result, ...(await getAssessment(user, id)) };
}

/**
 * Rekap kelas: matriks siswa × penilaian + nilai akhir & predikat.
 */
export async function getRecap(user, { class_id: classId, subject_id: subjectId }) {
  await assertCanTeach(user, classId, subjectId);
  const info = await AssessmentModel.findClassSubject(classId, subjectId);
  if (!info) throw ApiError.notFound('Kelas atau mata pelajaran tidak ditemukan');

  const [assessments, students, grades] = await Promise.all([
    AssessmentModel.list(classId, subjectId),
    AssessmentModel.findClassStudents(classId),
    AssessmentModel.findGradesForClassSubject(classId, subjectId),
  ]);
  // Urut kronologis untuk kolom rekap
  assessments.sort((x, y) => String(x.assessed_at).localeCompare(String(y.assessed_at)) || x.id - y.id);

  const scoreOf = new Map(grades.map((g) => [`${g.student_id}:${g.assessment_id}`, Number(g.score)]));
  const rows = students.map((s) => {
    const scores = assessments.map((a) => scoreOf.get(`${s.student_id}:${a.id}`) ?? null);
    const finalScore = weightedAverage(assessments.map((a, i) => ({ score: scores[i], weight: a.weight })));
    return {
      ...s,
      scores,
      missing: scores.filter((v) => v === null).length,
      final_score: finalScore,
      predicate: predicate(finalScore, info.kkm),
    };
  });

  const finals = rows.map((r) => r.final_score);
  return {
    ...info,
    assessments: assessments.map((a) => ({
      id: a.id, type: a.type, type_label: TYPE_LABELS[a.type], title: a.title, assessed_at: a.assessed_at, weight: a.weight,
    })),
    rows,
    summary: scoreStats(finals, info.kkm),
  };
}

/** Rekap dalam format CSV (dibuka di Excel versi Indonesia: pemisah ';' & desimal koma) */
export async function getRecapCsv(user, query) {
  const recap = await getRecap(user, query);
  const num = (v) => (v === null || v === undefined ? '' : String(v).replace('.', ','));
  const esc = (v) => `"${String(v ?? '').replaceAll('"', '""')}"`;

  const header = ['No', 'NIS', 'Nama',
    ...recap.assessments.map((a) => `${a.title} (${a.type_label}, bobot ${num(a.weight)})`),
    'Nilai Akhir', 'Predikat', 'Keterangan'];
  const lines = recap.rows.map((r, i) => [
    i + 1, esc(r.nis), esc(r.student_name), ...r.scores.map(num), num(r.final_score),
    r.predicate?.letter ?? '', r.predicate ? (r.predicate.passed ? 'Tuntas' : 'Belum tuntas') : 'Belum dinilai',
  ].join(';'));

  const meta = [`${esc(`Rekap Nilai ${recap.subject_name} - ${recap.class_name}`)}`, `${esc(`KKM ${num(recap.kkm)}`)}`, ''];
  const csv = [...meta, header.map(esc).join(';'), ...lines].join('\r\n');
  const filename = `rekap-nilai-${recap.class_name}-${recap.subject_name}`.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  return { csv: `﻿${csv}`, filename: `${filename}.csv` }; // BOM agar Excel membaca UTF-8
}

// ----------------------------------------------------------------------------
// Rapor siswa (siswa, orang tua, guru, admin)
// ----------------------------------------------------------------------------

export async function getStudentReport(user, studentId) {
  const student = await StudentModel.findById(studentId);
  if (!student) throw ApiError.notFound('Siswa tidak ditemukan');
  if (user.role === 'siswa' && student.user_id !== user.id) throw ApiError.forbidden();
  if (user.role === 'orang_tua' && !(await StudentModel.isChildOfParentUser(studentId, user.id))) {
    throw ApiError.forbidden();
  }

  const rows = await AssessmentModel.findStudentReport(studentId);
  const bySubject = new Map();
  for (const r of rows) {
    if (!bySubject.has(r.subject_id)) {
      bySubject.set(r.subject_id, {
        subject_id: r.subject_id, subject_name: r.subject_name, subject_code: r.subject_code, kkm: r.kkm, assessments: [],
      });
    }
    bySubject.get(r.subject_id).assessments.push({
      id: r.assessment_id, type: r.type, type_label: TYPE_LABELS[r.type], title: r.title,
      assessed_at: r.assessed_at, weight: r.weight, score: r.score, note: r.note,
    });
  }

  const subjects = [...bySubject.values()].map((s) => {
    const finalScore = weightedAverage(s.assessments);
    return {
      ...s,
      final_score: finalScore,
      predicate: predicate(finalScore, s.kkm),
      missing: s.assessments.filter((a) => a.score === null).length,
    };
  });
  const finals = subjects.map((s) => s.final_score).filter((v) => v !== null);

  return {
    student: { id: student.id, nis: student.nis, name: student.name },
    overall_average: finals.length ? Math.round((finals.reduce((a, b) => a + b, 0) / finals.length) * 100) / 100 : null,
    below_kkm: subjects.filter((s) => s.predicate && !s.predicate.passed).length,
    subjects,
  };
}
