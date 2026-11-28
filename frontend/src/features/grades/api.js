import { api } from '../../lib/api';

const unwrap = (res) => res.data.data;

export const gradeKeys = {
  teaching: ['grades', 'teaching'],
  assessments: (classId, subjectId) => ['grades', 'assessments', Number(classId), Number(subjectId)],
  assessment: (id) => ['grades', 'assessment', Number(id)],
  recap: (classId, subjectId) => ['grades', 'recap', Number(classId), Number(subjectId)],
  report: (studentId) => ['grades', 'report', Number(studentId)],
};

export const fetchTeaching = async () => unwrap(await api.get('/grades/teaching'));
export const fetchAssessments = async (classId, subjectId) => unwrap(
  await api.get('/assessments', { params: { class_id: classId, subject_id: subjectId } }),
);
export const fetchAssessment = async (id) => unwrap(await api.get(`/assessments/${id}`));
export const createAssessment = async (body) => unwrap(await api.post('/assessments', body));
export const updateAssessment = async (id, body) => unwrap(await api.patch(`/assessments/${id}`, body));
export const deleteAssessment = async (id) => unwrap(await api.delete(`/assessments/${id}`));
/** Simpan nilai; mengembalikan body lengkap (pesan + lembar nilai terbaru) */
export const saveScores = async (id, scores) => (await api.put(`/assessments/${id}/scores`, { scores })).data;

export const fetchRecap = async (classId, subjectId) => unwrap(
  await api.get('/grades/recap', { params: { class_id: classId, subject_id: subjectId } }),
);

/** Unduh rekap CSV (lewat axios agar header Authorization ikut terkirim) */
export async function downloadRecapCsv(classId, subjectId) {
  const res = await api.get('/grades/recap', {
    params: { class_id: classId, subject_id: subjectId, format: 'csv' },
    responseType: 'blob',
  });
  const filename = /filename="([^"]+)"/.exec(res.headers['content-disposition'] ?? '')?.[1] ?? 'rekap-nilai.csv';
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return filename;
}

export const fetchStudentReport = async (studentId) => unwrap(await api.get(`/grades/students/${studentId}`));
