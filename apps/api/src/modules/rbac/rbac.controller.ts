import { Controller, Get, Post, Patch, Param, Body, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { RbacGuard } from '../../common/guards/rbac.guard';
import { RequirePermissions } from '../../common/decorators/permissions.decorator';
import { RbacService } from './rbac.service';

@Controller('admin/roles')
@UseGuards(JwtAuthGuard, RbacGuard)
export class RbacController {
  constructor(private readonly rbacService: RbacService) {}

  @Get()
  @RequirePermissions('rbac:manage')
  getAll() {
    return this.rbacService.getRolesAndPermissions();
  }

  @Post()
  @RequirePermissions('rbac:manage')
  create(@Body() body: { name: string; displayName: string; description?: string; permissionIds?: string[] }) {
    return this.rbacService.createRole(body);
  }

  @Patch(':id/permissions')
  @RequirePermissions('rbac:manage')
  updatePermissions(@Param('id') id: string, @Body() body: { permissionIds: string[] }) {
    return this.rbacService.updateRolePermissions(id, body.permissionIds || []);
  }
}
