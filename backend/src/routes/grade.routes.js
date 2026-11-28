/**
 * Routes: Nilai
 *   /api/v1/grades       — kelas yang diajar, rekap kelas, rapor siswa
 *   /api/v1/assessments  — CRUD penilaian & input nilai
 */
import { Router } from 'express';
import { authenticate } from '../middlewares/auth.middleware.js';
import { authorize } from '../middlewares/role.middleware.js';
import { validate } from '../middlewares/validate.middleware.js';
import * as GradeController from '../controllers/grade.controller.js';
import {
  classSubjectQuery, recapQuery, assessmentIdParams, studentIdParams,
  createAssessmentBody, updateAssessmentBody, saveScoresBody,
} from '../validators/grade.validator.js';

const teacher = authorize('admin', 'guru');

// ---------------------------------------------------------------- /grades
export const gradeRouter = Router();
gradeRouter.use(authenticate);

gradeRouter.get('/teaching', teacher, GradeController.listTeaching);
gradeRouter.get('/recap', teacher, validate({ query: recapQuery }), GradeController.recap);
gradeRouter.get(
  '/students/:studentId',
  authorize('admin', 'guru', 'siswa', 'orang_tua'),
  validate({ params: studentIdParams }),
  GradeController.studentReport,
);

// ---------------------------------------------------------------- /assessments
export const assessmentRouter = Router();
assessmentRouter.use(authenticate, teacher);

assessmentRouter.get('/', validate({ query: classSubjectQuery }), GradeController.listAssessments);
assessmentRouter.post('/', validate({ body: createAssessmentBody }), GradeController.createAssessment);
assessmentRouter.get('/:id', validate({ params: assessmentIdParams }), GradeController.getAssessment);
assessmentRouter.patch('/:id', validate({ params: assessmentIdParams, body: updateAssessmentBody }), GradeController.updateAssessment);
assessmentRouter.delete('/:id', validate({ params: assessmentIdParams }), GradeController.deleteAssessment);
assessmentRouter.put('/:id/scores', validate({ params: assessmentIdParams, body: saveScoresBody }), GradeController.saveScores);
