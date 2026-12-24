import { Injectable, ConflictException } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';

@Injectable()
export class SubjectsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.subject.findMany({
      where: { isActive: true },
      orderBy: { title: 'asc' },
    });
  }

  async create(dto: { title: string; slug: string; description?: string }) {
    const slug = dto.slug.trim().toLowerCase().replace(/\s+/g, '-');
    const exists = await this.prisma.subject.findFirst({
      where: { OR: [{ title: dto.title.trim() }, { slug }] },
    });
    if (exists) throw new ConflictException('درسی با این عنوان یا شناسه وجود دارد');

    return this.prisma.subject.create({
      data: {
        title: dto.title.trim(),
        slug,
        description: dto.description?.trim(),
      },
    });
  }
}
