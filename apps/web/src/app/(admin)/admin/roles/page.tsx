'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Shield, Plus, Save, CheckCircle2, Lock, Loader2, X, AlertCircle } from 'lucide-react';
import { apiClient, toPersianDigits } from '@/lib/api-client';
import { PanelNavbar } from '@/components/layout/PanelNavbar';

interface PermissionItem {
  id: string;
  code: string;
  module: string;
  description: string;
}

interface RoleItem {
  id: string;
  name: string;
  displayName: string;
  description: string | null;
  isSystem: boolean;
  usersCount: number;
  permissionIds: string[];
}

const MODULE_LABELS: Record<string, string> = {
  teachers: 'مدیریت معلمان',
  students: 'مدیریت دانش‌آموزان',
  enrollments: 'قفل انتخاب معلم',
  classes: 'کلاس‌های آموزشی',
  sessions: 'جلسات زنده',
  recordings: 'ویدیوهای ضبط‌شده',
  files: 'فایل‌ها و جزوات',
  exams: 'آزمون‌ساز و تصحیح',
  notifications: 'اعلان‌ها',
  rbac: 'نقش‌ها و امنیت',
  reports: 'گزارش‌ها',
  settings: 'تنظیمات سایت',
};

export default function AdminRbacMatrixPage() {
  const queryClient = useQueryClient();
  const [selectedRoleId, setSelectedRoleId] = useState<string | null>(null);
  const [checkedPermIds, setCheckedPermIds] = useState<Set<string>>(new Set());
  const [saveNotice, setSaveNotice] = useState<string | null>(null);

  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newRoleName, setNewRoleName] = useState('');
  const [newRoleDisplay, setNewRoleDisplay] = useState('');
  const [newRoleDesc, setNewRoleDesc] = useState('');
  const [createError, setCreateError] = useState<string | null>(null);

  const { data, isLoading } = useQuery<{ roles: RoleItem[]; permissions: PermissionItem[] }>({
    queryKey: ['admin-rbac-roles'],
    queryFn: async () => (await apiClient.get('/admin/roles')).data.data,
  });

  const roles = data?.roles || [];
  const permissions = data?.permissions || [];

  useEffect(() => {
    if (!selectedRoleId && roles.length > 0) {
      const def = roles.find((r) => r.name !== 'ADMIN') || roles[0];
      setSelectedRoleId(def.id);
    }
  }, [roles, selectedRoleId]);

  const selectedRole = roles.find((r) => r.id === selectedRoleId) || null;
  const isAdminProtectedRole = selectedRole?.name === 'ADMIN';

  useEffect(() => {
    if (selectedRole) {
      setCheckedPermIds(new Set(selectedRole.permissionIds));
      setSaveNotice(null);
    }
  }, [selectedRole?.id, selectedRole?.permissionIds]);

  const groupedPermissions = useMemo(() => {
    const map = new Map<string, PermissionItem[]>();
    permissions.forEach((p) => {
      const list = map.get(p.module) || [];
      list.push(p);
      map.set(p.module, list);
    });
    return Array.from(map.entries());
  }, [permissions]);

  const updatePermissionsMutation = useMutation({
    mutationFn: async (payload: { roleId: string; permissionIds: string[] }) => {
      await apiClient.patch(`/admin/roles/${payload.roleId}/permissions`, {
        permissionIds: payload.permissionIds,
      });
    },
    onSuccess: () => {
      setSaveNotice('دسترسی‌ها ذخیره و کش Redis ابطال شد.');
      queryClient.invalidateQueries({ queryKey: ['admin-rbac-roles'] });
    },
  });

  const createRoleMutation = useMutation({
    mutationFn: async (payload: any) => (await apiClient.post('/admin/roles', payload)).data.data,
    onSuccess: (created) => {
      setShowCreateModal(false);
      setNewRoleName('');
      setNewRoleDisplay('');
      setNewRoleDesc('');
      queryClient.invalidateQueries({ queryKey: ['admin-rbac-roles'] });
      if (created?.id) setSelectedRoleId(created.id);
    },
    onError: (err: any) => setCreateError(err.response?.data?.message || 'خطا در ایجاد نقش'),
  });

  if (isLoading) {
    return (
      <div className="min-h-screen bg-slate-950">
        <PanelNavbar role="ADMIN" />
        <div className="flex h-80 items-center justify-center">
          <Loader2 className="h-8 w-8 animate-spin text-indigo-400" />
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <PanelNavbar role="ADMIN" />

      <div className="mx-auto max-w-7xl space-y-6 px-4 py-7 sm:px-8">
        <header className="flex flex-col justify-between gap-4 rounded-3xl border border-white/10 bg-slate-900/80 p-6 sm:flex-row sm:items-center">
          <div>
            <h1 className="flex items-center gap-2 text-xl font-bold text-white">
              <Shield className="h-5 w-5 text-indigo-400" />
              ماتریس دسترسی‌ها و نقش‌ها (RBAC)
            </h1>
            <p className="mt-1 text-xs text-slate-400">
              تغییر مجوز هر نقش بلافاصله در کش Redis اعمال می‌شود.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCreateModal(true)}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-indigo-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-indigo-500"
          >
            <Plus className="h-4 w-4" />
            نقش جدید
          </button>
        </header>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <aside className="space-y-2.5 lg:col-span-4">
            {roles.map((role) => (
              <button
                key={role.id}
                type="button"
                onClick={() => setSelectedRoleId(role.id)}
                className={`w-full rounded-2xl border p-4 text-right transition ${
                  role.id === selectedRoleId
                    ? 'border-indigo-400/60 bg-indigo-500/15'
                    : 'border-white/10 bg-slate-900/70 hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold text-white">{role.displayName}</span>
                  <span className="rounded bg-slate-950 px-2 py-0.5 font-mono text-[10px] text-cyan-300">
                    {role.name}
                  </span>
                </div>
                <p className="mt-2 text-[11px] text-slate-400">
                  {toPersianDigits(role.permissionIds.length)} مجوز • {toPersianDigits(role.usersCount)} کاربر
                </p>
              </button>
            ))}
          </aside>

          <main className="space-y-5 lg:col-span-8">
            {selectedRole && (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-white/10 bg-slate-900/80 p-5">
                  <div>
                    <h2 className="flex items-center gap-2 text-base font-bold text-white">
                      {selectedRole.displayName}
                      {isAdminProtectedRole && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[10px] text-amber-300">
                          <Lock className="h-3 w-3" /> محافظت‌شده
                        </span>
                      )}
                    </h2>
                    <p className="text-xs text-slate-400">
                      {toPersianDigits(checkedPermIds.size)} از {toPersianDigits(permissions.length)} مجوز فعال
                    </p>
                  </div>

                  {!isAdminProtectedRole && (
                    <button
                      type="button"
                      disabled={updatePermissionsMutation.isPending}
                      onClick={() =>
                        updatePermissionsMutation.mutate({
                          roleId: selectedRole.id,
                          permissionIds: Array.from(checkedPermIds),
                        })
                      }
                      className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-2.5 text-xs font-bold text-white hover:bg-emerald-500 disabled:opacity-40"
                    >
                      {updatePermissionsMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Save className="h-4 w-4" />
                      )}
                      ذخیره تغییرات
                    </button>
                  )}
                </div>

                {saveNotice && (
                  <div className="flex items-center gap-2 rounded-2xl border border-emerald-500/35 bg-emerald-500/10 p-3.5 text-xs text-emerald-200">
                    <CheckCircle2 className="h-4 w-4" />
                    <span>{saveNotice}</span>
                  </div>
                )}

                <div className="space-y-4">
                  {groupedPermissions.map(([moduleKey, modulePerms]) => (
                    <section
                      key={moduleKey}
                      className="rounded-3xl border border-white/10 bg-slate-900/70 p-5"
                    >
                      <h3 className="mb-3 border-b border-white/10 pb-2 text-xs font-bold text-indigo-300">
                        {MODULE_LABELS[moduleKey] || moduleKey}
                      </h3>
                      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                        {modulePerms.map((perm) => {
                          const checked = isAdminProtectedRole || checkedPermIds.has(perm.id);
                          return (
                            <label
                              key={perm.id}
                              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 ${
                                checked
                                  ? 'border-indigo-400/35 bg-indigo-500/10'
                                  : 'border-white/5 bg-slate-950/50'
                              }`}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                disabled={isAdminProtectedRole}
                                onChange={() => {
                                  setCheckedPermIds((prev) => {
                                    const next = new Set(prev);
                                    if (next.has(perm.id)) next.delete(perm.id);
                                    else next.add(perm.id);
                                    return next;
                                  });
                                }}
                                className="mt-1 h-4 w-4 accent-indigo-500"
                              />
                              <div>
                                <p className="text-xs font-medium text-white">{perm.description}</p>
                                <p dir="ltr" className="text-right font-mono text-[10px] text-slate-400">
                                  {perm.code}
                                </p>
                              </div>
                            </label>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </main>
        </div>
      </div>

      {showCreateModal && (
        <div
          dir="rtl"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-md"
          onClick={() => setShowCreateModal(false)}
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              createRoleMutation.mutate({
                name: newRoleName.trim().toUpperCase().replace(/\s+/g, '_'),
                displayName: newRoleDisplay.trim(),
                description: newRoleDesc.trim() || undefined,
                permissionIds: [],
              });
            }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-3xl border border-white/15 bg-slate-900 p-6"
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold text-white">نقش جدید</h2>
              <button type="button" onClick={() => setShowCreateModal(false)}>
                <X className="h-4 w-4 text-slate-400" />
              </button>
            </div>
            {createError && (
              <div className="flex items-center gap-1.5 text-xs text-rose-300">
                <AlertCircle className="h-4 w-4" />
                {createError}
              </div>
            )}
            <input
              required
              dir="ltr"
              placeholder="SUPPORT_STAFF"
              value={newRoleName}
              onChange={(e) => setNewRoleName(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
            <input
              required
              placeholder="عنوان فارسی (مثلاً پشتیبان)"
              value={newRoleDisplay}
              onChange={(e) => setNewRoleDisplay(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 px-3.5 py-2.5 text-xs text-white"
            />
            <textarea
              rows={2}
              placeholder="توضیحات"
              value={newRoleDesc}
              onChange={(e) => setNewRoleDesc(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-slate-950 p-3 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                type="submit"
                disabled={createRoleMutation.isPending}
                className="rounded-xl bg-indigo-600 px-5 py-2 text-xs font-bold text-white"
              >
                ایجاد
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
