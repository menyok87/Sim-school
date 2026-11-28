/**
 * Grade Controller — penilaian & nilai.
 */
import * as GradeService from '../services/grade.service.js';
import { sendSuccess } from '../utils/response.js';

/** GET /api/v1/grades/teaching — kelas & mapel yang bisa dinilai */
export async function listTeaching(req, res) {
  const data = await GradeService.listTeaching(req.user);
  return sendSuccess(res, { message: 'Kelas dan mata pelajaran', data });
}

/** GET /api/v1/grades/recap?class_id=&subject_id=&format=json|csv */
export async function recap(req, res) {
  if (req.validated.query.format === 'csv') {
    const { csv, filename } = await GradeService.getRecapCsv(req.user, req.validated.query);
    res.set('Content-Type', 'text/csv; charset=utf-8');
    res.set('Content-Disposition', `attachment; filename="${filename}"`);
    return res.send(csv);
  }
  const data = await GradeService.getRecap(req.user, req.validated.query);
  return sendSuccess(res, { message: 'Rekap nilai', data });
}

/** GET /api/v1/grades/students/:studentId — rapor nilai siswa */
export async function studentReport(req, res) {
  const data = await GradeService.getStudentReport(req.user, req.validated.params.studentId);
  return sendSuccess(res, { message: 'Rapor nilai', data });
}

/** GET /api/v1/assessments?class_id=&subject_id= */
export async function listAssessments(req, res) {
  const data = await GradeService.listAssessments(req.user, req.validated.query);
  return sendSuccess(res, { message: 'Daftar penilaian', data });
}

/** POST /api/v1/assessments */
export async function createAssessment(req, res) {
  const data = await GradeService.createAssessment(req.user, req.validated.body);
  return sendSuccess(res, { status: 201, message: 'Penilaian dibuat', data });
}

/** GET /api/v1/assessments/:id — penilaian + lembar nilai */
export async function getAssessment(req, res) {
  const data = await GradeService.getAssessment(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Detail penilaian', data });
}

/** PATCH /api/v1/assessments/:id */
export async function updateAssessment(req, res) {
  const data = await GradeService.updateAssessment(req.user, req.validated.params.id, req.validated.body);
  return sendSuccess(res, { message: 'Penilaian diperbarui', data });
}

/** DELETE /api/v1/assessments/:id */
export async function deleteAssessment(req, res) {
  await GradeService.deleteAssessment(req.user, req.validated.params.id);
  return sendSuccess(res, { message: 'Penilaian dan seluruh nilainya dihapus' });
}

/** PUT /api/v1/assessments/:id/scores */
export async function saveScores(req, res) {
  const data = await GradeService.saveScores(req.user, req.validated.params.id, req.validated.body);
  return sendSuccess(res, { message: `${data.saved} nilai disimpan${data.cleared ? `, ${data.cleared} dikosongkan` : ''}`, data });
}
