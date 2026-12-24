import { Controller, Get, Post, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { CurrentUser, RequestUser } from '../../common/decorators/current-user.decorator';
import { ExamsService } from './exams.service';

@Controller()
@UseGuards(JwtAuthGuard, RbacGuard)
export class ExamsController {
  constructor(private readonly examsService: ExamsService) {}

  @Get('teacher/classes/:id/exams')
  @RequirePermissions('exam:create')
  listTeacherExams(@CurrentUser() user: RequestUser, @Param('id') classId: string) {
    return this.examsService.listClassExamsForTeacher(user.userId, classId);
  }

  @Post('teacher/classes/:id/exams')
  @RequirePermissions('exam:create')
  createExam(
    @CurrentUser() user: RequestUser,
    @Param('id') classId: string,
    @Body() body: any,
  ) {
    return this.examsService.createExam(user.userId, classId, body);
  }

  @Get('teacher/exams/:examId/attempts')
  @RequirePermissions('exam:grade')
  getAttempts(@CurrentUser() user: RequestUser, @Param('examId') examId: string) {
    return this.examsService.getExamAttemptsForTeacher(user.userId, examId);
  }

  @Patch('teacher/answers/:answerId/grade')
  @RequirePermissions('exam:grade')
  gradeAnswer(
    @CurrentUser() user: RequestUser,
    @Param('answerId') answerId: string,
    @Body() body: { awardedScore: number; teacherFeedback?: string },
  ) {
    return this.examsService.gradeDescriptiveAnswer(
      user.userId,
      answerId,
      Number(body.awardedScore),
      body.teacherFeedback,
    );
  }

  @Post('student/exams/:examId/start')
  @RequirePermissions('exam:take')
  startExam(@CurrentUser() user: RequestUser, @Param('examId') examId: string) {
    return this.examsService.startExamForStudent(user.userId, examId);
  }

  @Post('student/exams/:examId/submit')
  @RequirePermissions('exam:take')
  submitExam(
    @CurrentUser() user: RequestUser,
    @Param('examId') examId: string,
    @Body() body: { answers: any[] },
  ) {
    return this.examsService.submitExamForStudent(user.userId, examId, body.answers || []);
  }

  @Get('student/exams/:examId/result')
  @RequirePermissions('exam:take')
  getResult(@CurrentUser() user: RequestUser, @Param('examId') examId: string) {
    return this.examsService.getExamResultForStudent(user.userId, examId);
  }
}
