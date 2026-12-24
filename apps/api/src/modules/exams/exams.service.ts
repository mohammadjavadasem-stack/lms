import {
  Injectable,
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import { S3StorageService } from '../files/s3-storage.service';

@Injectable()
export class ExamsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly s3: S3StorageService,
  ) {}

  async listClassExamsForTeacher(teacherUserId: string, classId: string) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, teacher: { userId: teacherUserId } },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این کلاس ندارید');

    const exams = await this.prisma.exam.findMany({
      where: { classId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: { select: { questions: true, attempts: true } },
        attempts: { where: { status: 'SUBMITTED' }, select: { id: true } },
      },
    });

    return exams.map((ex) => ({
      id: ex.id,
      classId: ex.classId,
      title: ex.title,
      description: ex.description,
      durationMinutes: ex.durationMinutes,
      totalScore: Number(ex.totalScore),
      startsAt: ex.startsAt,
      endsAt: ex.endsAt,
      isPublished: ex.isPublished,
      questionsCount: ex._count.questions,
      attemptsCount: ex._count.attempts,
      pendingGradingCount: ex.attempts.length,
    }));
  }

  async createExam(
    teacherUserId: string,
    classId: string,
    dto: {
      title: string;
      description?: string;
      durationMinutes: number;
      startsAt: string;
      endsAt: string;
      shuffleQuestions?: boolean;
      questions: Array<{
        questionType: 'MULTIPLE_CHOICE' | 'DESCRIPTIVE';
        questionText: string;
        optionsJson?: Array<{ id: string; text: string }>;
        correctOptionId?: string;
        score: number;
      }>;
    },
  ) {
    const cls = await this.prisma.class.findFirst({
      where: { id: classId, teacher: { userId: teacherUserId } },
      include: { teacher: true },
    });
    if (!cls) throw new ForbiddenException('دسترسی به این کلاس ندارید');
    if (!dto.questions?.length) throw new BadRequestException('آزمون باید حداقل یک سوال داشته باشد');

    const startsAt = new Date(dto.startsAt);
    const endsAt = new Date(dto.endsAt);
    if (endsAt <= startsAt) {
      throw new BadRequestException('زمان پایان آزمون باید بعد از زمان شروع باشد');
    }

    const totalScore = dto.questions.reduce((sum, q) => sum + Number(q.score), 0);

    for (const q of dto.questions) {
      if (q.questionType === 'MULTIPLE_CHOICE') {
        if (!q.optionsJson || q.optionsJson.length < 2 || !q.correctOptionId) {
          throw new BadRequestException('سوالات چندگزینه‌ای باید حداقل ۲ گزینه و پاسخ صحیح داشته باشند');
        }
      }
    }

    return this.prisma.exam.create({
      data: {
        classId,
        createdBy: cls.teacher.id,
        title: dto.title.trim(),
        description: dto.description?.trim(),
        durationMinutes: Number(dto.durationMinutes),
        totalScore,
        startsAt,
        endsAt,
        shuffleQuestions: Boolean(dto.shuffleQuestions),
        isPublished: true,
        questions: {
          create: dto.questions.map((q, index) => ({
            orderIndex: index + 1,
            questionType: q.questionType,
            questionText: q.questionText.trim(),
            optionsJson: q.optionsJson ?? undefined,
            correctOptionId: q.correctOptionId ?? null,
            score: Number(q.score),
          })),
        },
      },
      include: { questions: true },
    });
  }

  async getExamAttemptsForTeacher(teacherUserId: string, examId: string) {
    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: { class: { include: { teacher: true } } },
    });
    if (!exam) throw new NotFoundException('آزمون یافت نشد');
    if (exam.class.teacher.userId !== teacherUserId) {
      throw new ForbiddenException('دسترسی به پاسخنامه‌های این آزمون ندارید');
    }

    const attempts = await this.prisma.examAttempt.findMany({
      where: { examId, status: { in: ['SUBMITTED', 'GRADED'] } },
      orderBy: { submittedAt: 'desc' },
      include: {
        student: {
          include: { user: { select: { firstName: true, lastName: true, phone: true } } },
        },
        answers: {
          include: { question: true },
        },
      },
    });

    const mappedAttempts = await Promise.all(
      attempts.map(async (att) => ({
        id: att.id,
        examId: att.examId,
        status: att.status,
        startedAt: att.startedAt,
        submittedAt: att.submittedAt,
        obtainedScore: att.obtainedScore !== null ? Number(att.obtainedScore) : null,
        student: {
          id: att.student.id,
          fullName: `${att.student.user.firstName} ${att.student.user.lastName}`,
          phone: att.student.user.phone,
        },
        answers: await Promise.all(
          att.answers.map(async (ans) => ({
            id: ans.id,
            questionId: ans.questionId,
            selectedOptionId: ans.selectedOptionId,
            descriptiveText: ans.descriptiveText,
            attachmentUrl: ans.attachmentKey
              ? await this.s3.getPresignedGetUrl('class-files', ans.attachmentKey, 600)
              : null,
            awardedScore: ans.awardedScore !== null ? Number(ans.awardedScore) : null,
            teacherFeedback: ans.teacherFeedback,
            question: {
              id: ans.question.id,
              orderIndex: ans.question.orderIndex,
              questionType: ans.question.questionType,
              questionText: ans.question.questionText,
              optionsJson: ans.question.optionsJson,
              correctOptionId: ans.question.correctOptionId,
              score: Number(ans.question.score),
            },
          })),
        ),
      })),
    );

    return {
      exam: {
        id: exam.id,
        classId: exam.classId,
        title: exam.title,
        totalScore: Number(exam.totalScore),
      },
      attempts: mappedAttempts,
    };
  }

  async gradeDescriptiveAnswer(
    teacherUserId: string,
    answerId: string,
    awardedScore: number,
    teacherFeedback?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const answer = await tx.answer.findUnique({
        where: { id: answerId },
        include: {
          question: {
            include: { exam: { include: { class: { include: { teacher: true } } } } },
          },
        },
      });
      if (!answer) throw new NotFoundException('پاسخ یافت نشد');
      if (answer.question.exam.class.teacher.userId !== teacherUserId) {
        throw new ForbiddenException('شما مجاز به تصحیح این آزمون نیستید');
      }
      if (awardedScore < 0 || awardedScore > Number(answer.question.score)) {
        throw new BadRequestException(`نمره باید بین ۰ تا ${answer.question.score} باشد`);
      }

      await tx.answer.update({
        where: { id: answerId },
        data: {
          awardedScore,
          teacherFeedback: teacherFeedback ?? null,
          gradedBy: answer.question.exam.class.teacher.id,
          gradedAt: new Date(),
        },
      });

      const allAnswers = await tx.answer.findMany({ where: { attemptId: answer.attemptId } });
      const totalObtained = allAnswers.reduce((acc, a) => acc + Number(a.awardedScore ?? 0), 0);
      const allGraded = allAnswers.every((a) => a.awardedScore !== null);

      return tx.examAttempt.update({
        where: { id: answer.attemptId },
        data: {
          obtainedScore: totalObtained,
          status: allGraded ? 'GRADED' : 'SUBMITTED',
        },
      });
    });
  }

  async startExamForStudent(studentUserId: string, examId: string) {
    const student = await this.prisma.student.findUnique({ where: { userId: studentUserId } });
    if (!student) throw new NotFoundException('پروفایل دانش‌آموز یافت نشد');

    const exam = await this.prisma.exam.findUnique({
      where: { id: examId },
      include: { questions: { orderBy: { orderIndex: 'asc' } } },
    });
    if (!exam || !exam.isPublished) throw new NotFoundException('آزمون یافت نشد');

    const enrolled = await this.prisma.enrollment.findFirst({
      where: { classId: exam.classId, studentId: student.id },
    });
    if (!enrolled) throw new ForbiddenException('شما در کلاس این آزمون ثبت‌نام نکرده‌اید');

    const now = new Date();
    let attempt = await this.prisma.examAttempt.findUnique({
      where: { examId_studentId: { examId, studentId: student.id } },
    });

    if (!attempt) {
      if (now < exam.startsAt) {
        throw new ForbiddenException('زمان شروع این آزمون هنوز فرا نرسیده است');
      }
      if (now > exam.endsAt) {
        throw new ForbiddenException('مهلت شرکت در این آزمون به پایان رسیده است');
      }
      attempt = await this.prisma.examAttempt.create({
        data: { examId, studentId: student.id, startedAt: now, status: 'IN_PROGRESS' },
      });
    }

    const durationDeadline = new Date(
      attempt.startedAt.getTime() + exam.durationMinutes * 60 * 1000,
    );
    const deadlineAt = durationDeadline < exam.endsAt ? durationDeadline : exam.endsAt;

    const orderedQuestions = [...exam.questions];
    if (exam.shuffleQuestions) {
      orderedQuestions.sort((a, b) =>
        `${attempt!.id}:${a.id}`.localeCompare(`${attempt!.id}:${b.id}`),
      );
    }

    return {
      attemptId: attempt.id,
      status: attempt.status,
      serverNow: now.toISOString(),
      deadlineAt: deadlineAt.toISOString(),
      exam: {
        id: exam.id,
        classId: exam.classId,
        title: exam.title,
        description: exam.description,
        durationMinutes: exam.durationMinutes,
        totalScore: Number(exam.totalScore),
      },
      questions: orderedQuestions.map(({ correctOptionId, ...safeQuestion }) => ({
        ...safeQuestion,
        score: Number(safeQuestion.score),
      })),
    };
  }

  async submitExamForStudent(
    studentUserId: string,
    examId: string,
    answersDto: Array<{ questionId: string; selectedOptionId?: string; descriptiveText?: string }>,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const student = await tx.student.findUniqueOrThrow({ where: { userId: studentUserId } });
      const attempt = await tx.examAttempt.findUnique({
        where: { examId_studentId: { examId, studentId: student.id } },
        include: { exam: { include: { questions: true } } },
      });

      if (!attempt || attempt.status !== 'IN_PROGRESS') {
        throw new BadRequestException('آزمون فعالی برای ثبت وجود ندارد یا قبلاً ارسال شده است');
      }

      const deadlineMs =
        attempt.startedAt.getTime() + (attempt.exam.durationMinutes * 60 + 90) * 1000;
      const hardEndMs = attempt.exam.endsAt.getTime() + 90 * 1000;
      if (Date.now() > Math.min(deadlineMs, hardEndMs)) {
        throw new ForbiddenException('مهلت زمانی ارسال پاسخنامه به پایان رسیده است');
      }

      const answerInputMap = new Map((answersDto || []).map((a) => [a.questionId, a]));
      let autoGradedSum = 0;
      let hasDescriptive = false;

      for (const question of attempt.exam.questions) {
        const input = answerInputMap.get(question.id);
        let awardedScore: number | null = null;

        if (question.questionType === 'MULTIPLE_CHOICE') {
          awardedScore =
            input?.selectedOptionId && input.selectedOptionId === question.correctOptionId
              ? Number(question.score)
              : 0;
          autoGradedSum += awardedScore;
        } else {
          hasDescriptive = true;
        }

        await tx.answer.upsert({
          where: { attemptId_questionId: { attemptId: attempt.id, questionId: question.id } },
          update: {
            selectedOptionId: input?.selectedOptionId ?? null,
            descriptiveText: input?.descriptiveText ?? null,
            awardedScore,
          },
          create: {
            attemptId: attempt.id,
            questionId: question.id,
            studentId: student.id,
            selectedOptionId: input?.selectedOptionId ?? null,
            descriptiveText: input?.descriptiveText ?? null,
            awardedScore,
          },
        });
      }

      return tx.examAttempt.update({
        where: { id: attempt.id },
        data: {
          submittedAt: new Date(),
          obtainedScore: autoGradedSum,
          status: hasDescriptive ? 'SUBMITTED' : 'GRADED',
        },
      });
    });
  }

  async getExamResultForStudent(studentUserId: string, examId: string) {
    const student = await this.prisma.student.findUniqueOrThrow({
      where: { userId: studentUserId },
    });
    const attempt = await this.prisma.examAttempt.findUnique({
      where: { examId_studentId: { examId, studentId: student.id } },
      include: {
        exam: true,
        answers: { include: { question: true } },
      },
    });

    if (!attempt || attempt.status === 'IN_PROGRESS') {
      throw new NotFoundException('کارنامه این آزمون هنوز ثبت نشده است');
    }

    return {
      attemptId: attempt.id,
      status: attempt.status,
      startedAt: attempt.startedAt,
      submittedAt: attempt.submittedAt,
      obtainedScore: Number(attempt.obtainedScore ?? 0),
      exam: {
        id: attempt.exam.id,
        classId: attempt.exam.classId,
        title: attempt.exam.title,
        totalScore: Number(attempt.exam.totalScore),
      },
      answers: attempt.answers.map((a) => ({
        id: a.id,
        selectedOptionId: a.selectedOptionId,
        descriptiveText: a.descriptiveText,
        awardedScore: a.awardedScore !== null ? Number(a.awardedScore) : null,
        teacherFeedback: a.teacherFeedback,
        question: {
          id: a.question.id,
          orderIndex: a.question.orderIndex,
          questionType: a.question.questionType,
          questionText: a.question.questionText,
          optionsJson: a.question.optionsJson,
          correctOptionId: a.question.correctOptionId,
          score: Number(a.question.score),
        },
      })),
    };
  }
}
