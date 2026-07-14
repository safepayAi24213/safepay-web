"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "motion/react";

import { admin, type RoleDTO } from "@/lib/api";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";

function KeyIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
      <path d="m21 2-2 2m-7.61 7.61a5.5 5.5 0 1 1-7.778 7.778 5.5 5.5 0 0 1 7.777-7.777zm0 0L15.5 7.5m0 0 1.5 1.5M15.5 7.5 14 6" />
    </svg>
  );
}

export default function RolesPage() {
  const [roles, setRoles] = useState<RoleDTO[]>([]);
  const [systemPermissions, setSystemPermissions] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [reloadKey, setReloadKey] = useState(0);

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<"all" | "system" | "custom">("all");

  // Modal / Action States
  const [createOpen, setCreateOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  // Active items
  const [viewingRole, setViewingRole] = useState<RoleDTO | null>(null);
  const [deletingRole, setDeletingRole] = useState<RoleDTO | null>(null);

  // Form Fields
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);

  const [editRoleName, setEditRoleName] = useState("");
  const [editRoleDesc, setEditRoleDesc] = useState("");
  const [editSelectedPerms, setEditSelectedPerms] = useState<string[]>([]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const filteredRoles = useMemo(() => {
    return roles.filter((r) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        r.name.toLowerCase().includes(q) ||
        (r.description && r.description.toLowerCase().includes(q));

      const isSystem = ["admin", "analyst", "compliance", "user"].includes(r.name);
      const matchesType =
        typeFilter === "all" ||
        (typeFilter === "system" && isSystem) ||
        (typeFilter === "custom" && !isSystem);

      return matchesSearch && matchesType;
    });
  }, [roles, searchQuery, typeFilter]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([admin.listRoles(), admin.listPermissions()])
      .then(([rList, pList]) => {
        if (cancelled) return;
        setRoles(rList);
        setSystemPermissions(pList);
      })
      .catch((err) => {
        console.error("Failed to load roles and permissions:", err);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [reloadKey]);

  const handleTogglePermission = (perm: string, isEdit: boolean) => {
    if (isEdit) {
      setEditSelectedPerms((prev) =>
        prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
      );
    } else {
      setSelectedPermissions((prev) =>
        prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
      );
    }
  };

  const handleCreateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRoleName.trim()) {
      setError("Role name is required");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await admin.createRole({
        name: newRoleName.trim(),
        description: newRoleDesc.trim() || undefined,
        permissions: selectedPermissions,
      });
      setNewRoleName("");
      setNewRoleDesc("");
      setSelectedPermissions([]);
      setCreateOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to create role");
    } finally {
      setBusy(false);
    }
  };

  const handleViewRole = (r: RoleDTO) => {
    setViewingRole(r);
    setViewOpen(true);
  };

  const handleEditRole = (r: RoleDTO) => {
    setViewingRole(r);
    setEditRoleName(r.name);
    setEditRoleDesc(r.description || "");
    setEditSelectedPerms(r.permissions);
    setError(null);
    setEditOpen(true);
  };

  const handleDeleteRoleClick = (r: RoleDTO) => {
    setDeletingRole(r);
    setError(null);
    setDeleteOpen(true);
  };

  const handleUpdateRole = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!viewingRole) return;
    if (!editRoleName.trim()) {
      setError("Role name is required");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await admin.updateRole(viewingRole.id, {
        name: editRoleName.trim(),
        description: editRoleDesc.trim() || undefined,
        permissions: editSelectedPerms,
      });
      setEditOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update role");
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteRoleConfirm = async () => {
    if (!deletingRole) return;
    setBusy(true);
    setError(null);
    try {
      await admin.deleteRole(deletingRole.id);
      setDeleteOpen(false);
      setReloadKey((k) => k + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to delete role");
    } finally {
      setBusy(false);
    }
  };

  const columns: DataTableColumn<RoleDTO>[] = [
    {
      key: "name",
      header: "Role Name",
      render: (r) => (
        <div className="flex items-center gap-2">
          <span className="font-semibold text-text capitalize">{r.name}</span>
          {["admin", "analyst", "compliance", "user"].includes(r.name) && (
            <Badge tone="primary">System</Badge>
          )}
        </div>
      ),
    },
    {
      key: "description",
      header: "Description",
      render: (r) => (
        <span className="text-xs text-text-muted">
          {r.description || "No description provided."}
        </span>
      ),
    },
    {
      key: "permissions",
      header: "Permissions",
      render: (r) => (
        <Badge tone={r.name === "admin" ? "ai" : "muted"}>
          {r.permissions.length} permissions
        </Badge>
      ),
    },
    {
      key: "actions",
      header: "Actions",
      render: (r) => {
        const isSystem = ["admin", "analyst", "compliance", "user"].includes(r.name);
        return (
          <div className="flex items-center gap-2">
            <button
              onClick={() => handleViewRole(r)}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-bg hover:bg-surface border border-border/80 text-text-secondary hover:text-text transition cursor-pointer"
            >
              View
            </button>
            <button
              onClick={() => handleEditRole(r)}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-bg hover:bg-surface border border-border/80 text-text-secondary hover:text-text transition cursor-pointer"
            >
              Edit
            </button>
            <button
              onClick={() => handleDeleteRoleClick(r)}
              disabled={isSystem}
              className="px-2.5 py-1 rounded text-xs font-semibold bg-danger/10 hover:bg-danger/20 border border-danger/20 text-danger transition disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              Delete
            </button>
          </div>
        );
      },
    },
  ];

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <PageHeader title="Roles & Permissions" subtitle="Manage dynamic system roles and RBAC permissions." />
        <button
          onClick={() => {
            setCreateOpen(true);
            setError(null);
          }}
          className="flex items-center gap-1.5 px-4 h-10 rounded-lg bg-primary text-[#0B1220] text-sm font-semibold hover:brightness-110 active:scale-98 transition duration-200 cursor-pointer"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Create Role
        </button>
      </div>

      {/* Filters Bar */}
      <div className="flex flex-col sm:flex-row gap-3 mb-6 bg-surface/35 p-3 rounded-xl border border-border/60">
        <div className="relative flex-1">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search roles by name or description..."
            className="h-10 w-full rounded-lg border border-border/80 bg-bg/40 pl-9 pr-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 placeholder:text-text-muted/65 transition-all duration-200"
          />
          <div className="absolute left-3 top-1/2 -translate-y-1/2 text-text-muted">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="11" cy="11" r="8" />
              <line x1="21" y1="21" x2="16.65" y2="16.65" />
            </svg>
          </div>
        </div>

        <div className="relative w-full sm:w-48 shrink-0">
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value as any)}
            className="h-10 w-full rounded-lg border border-border/80 bg-bg/40 px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 appearance-none cursor-pointer pr-9"
          >
            <option value="all" className="bg-[#0B1220] text-text">All Roles</option>
            <option value="system" className="bg-[#0B1220] text-text">System Roles</option>
            <option value="custom" className="bg-[#0B1220] text-text">Custom Roles</option>
          </select>
          <div className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-text-muted">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="6 9 12 15 18 9" />
            </svg>
          </div>
        </div>
      </div>

      {loading && roles.length === 0 ? (
        <div className="py-20 text-center text-text-muted text-sm animate-pulse">
          Loading system roles and permissions...
        </div>
      ) : roles.length === 0 ? (
        <EmptyState
          icon={<KeyIcon />}
          title="No Roles Defined"
          description="Create custom roles to assign permissions to your staff."
        />
      ) : (
        <MotionCard index={0} className="overflow-hidden">
          <DataTable
            rows={filteredRoles}
            columns={columns}
            rowKey={(r) => r.id}
            loading={loading}
            empty={
              <EmptyState
                icon={<KeyIcon />}
                title="No matching roles"
                description="Try clearing your search query or changing the filter type."
              />
            }
          />
        </MotionCard>
      )}

      {/* Role Creation Modal */}
      <AnimatePresence>
        {createOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => !busy && setCreateOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-sm cursor-pointer"
            />
            <div className="flex min-h-screen items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                className="relative w-full max-w-lg rounded-2xl border border-border/80 bg-surface-elevated/95 backdrop-blur-xl p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-10 flex flex-col max-h-[85vh] overflow-hidden"
              >
                <div className="flex items-center justify-between pb-3 border-b border-border/40 mb-4 shrink-0">
                  <h3 className="text-base font-bold text-text">Create Custom Role</h3>
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    disabled={busy}
                    className="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface/50 transition cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>

                {error && (
                  <div className="text-xs text-danger bg-danger/10 border border-danger/20 p-3 rounded-lg mb-4 shrink-0">
                    {error}
                  </div>
                )}

                <form onSubmit={handleCreateRole} className="flex-1 flex flex-col overflow-hidden space-y-4">
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-1.5 uppercase tracking-wide">
                        Role Name (e.g. "compliance_manager")
                      </label>
                      <input
                        required
                        value={newRoleName}
                        onChange={(e) => setNewRoleName(e.target.value)}
                        placeholder="Enter role name"
                        disabled={busy}
                        className="h-10 w-full rounded-lg border border-border bg-bg/50 px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition duration-200"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-1.5 uppercase tracking-wide">
                        Role Description
                      </label>
                      <textarea
                        value={newRoleDesc}
                        onChange={(e) => setNewRoleDesc(e.target.value)}
                        placeholder="Enter what this role represents in the system"
                        disabled={busy}
                        rows={2}
                        className="w-full rounded-lg border border-border bg-bg/50 p-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition duration-200"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-2 uppercase tracking-wide">
                        Select Permissions
                      </label>
                      <div className="border border-border/80 rounded-lg divide-y divide-border/60 max-h-[180px] overflow-y-auto pr-1 bg-bg bg-opacity-40">
                        {systemPermissions.map((p) => {
                          const checked = selectedPermissions.includes(p);
                          return (
                            <label
                              key={p}
                              className="flex items-start gap-3 px-3 py-2 cursor-pointer hover:bg-surface/40 transition select-none"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleTogglePermission(p, false)}
                                className="mt-0.5 rounded border-border text-primary focus:ring-primary/30"
                              />
                              <span className="text-xs font-semibold text-text font-mono block capitalize">
                                {p.replace(/_/g, " ")}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 justify-end pt-4 border-t border-border/40 shrink-0">
                    <button
                      type="button"
                      onClick={() => setCreateOpen(false)}
                      disabled={busy}
                      className="h-10 px-4 rounded-lg border border-border bg-bg hover:bg-surface text-xs font-semibold text-text-secondary hover:text-text transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-10 px-5 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 disabled:opacity-50 transition duration-200 cursor-pointer text-xs"
                    >
                      {busy ? "Creating..." : "Save Custom Role"}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Role Editing Modal */}
      <AnimatePresence>
        {editOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => !busy && setEditOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-sm cursor-pointer"
            />
            <div className="flex min-h-screen items-center justify-center p-4">
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95, y: 10 }}
                className="relative w-full max-w-lg rounded-2xl border border-border/80 bg-surface-elevated/95 backdrop-blur-xl p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-10 flex flex-col max-h-[85vh] overflow-hidden"
              >
                <div className="flex items-center justify-between pb-3 border-b border-border/40 mb-4 shrink-0">
                  <h3 className="text-base font-bold text-text">
                    {viewingRole && ["admin", "analyst", "compliance", "user"].includes(viewingRole.name)
                      ? "Edit System Role"
                      : "Edit Custom Role"}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setEditOpen(false)}
                    disabled={busy}
                    className="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface/50 transition cursor-pointer"
                  >
                    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <line x1="18" y1="6" x2="6" y2="18" />
                      <line x1="6" y1="6" x2="18" y2="18" />
                    </svg>
                  </button>
                </div>

                {error && (
                  <div className="text-xs text-danger bg-danger/10 border border-danger/20 p-3 rounded-lg mb-4 shrink-0">
                    {error}
                  </div>
                )}

                <form onSubmit={handleUpdateRole} className="flex-1 flex flex-col overflow-hidden space-y-4">
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-1.5 uppercase tracking-wide">
                        Role Name
                      </label>
                      <input
                        required
                        value={editRoleName}
                        onChange={(e) => setEditRoleName(e.target.value)}
                        placeholder="Enter role name"
                        disabled={busy || (viewingRole ? ["admin", "analyst", "compliance", "user"].includes(viewingRole.name) : false)}
                        className="h-10 w-full rounded-lg border border-border bg-bg/50 px-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition duration-200 disabled:opacity-60 disabled:cursor-not-allowed"
                      />
                      {viewingRole && ["admin", "analyst", "compliance", "user"].includes(viewingRole.name) && (
                        <p className="text-[10px] text-text-muted/80 mt-1">System-reserved role names cannot be renamed.</p>
                      )}
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-1.5 uppercase tracking-wide">
                        Role Description
                      </label>
                      <textarea
                        value={editRoleDesc}
                        onChange={(e) => setEditRoleDesc(e.target.value)}
                        placeholder="Enter what this role represents in the system"
                        disabled={busy}
                        rows={2}
                        className="w-full rounded-lg border border-border bg-bg/50 p-3 text-sm text-text outline-none focus:border-primary focus:ring-2 focus:ring-primary/20 transition duration-200"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-bold text-text-muted/65 block mb-2 uppercase tracking-wide">
                        Select Permissions
                      </label>
                      <div className="border border-border/80 rounded-lg divide-y divide-border/60 max-h-[180px] overflow-y-auto pr-1 bg-bg bg-opacity-40">
                        {systemPermissions.map((p) => {
                          const checked = editSelectedPerms.includes(p);
                          return (
                            <label
                              key={p}
                              className="flex items-start gap-3 px-3 py-2 cursor-pointer hover:bg-surface/40 transition select-none"
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => handleTogglePermission(p, true)}
                                className="mt-0.5 rounded border-border text-primary focus:ring-primary/30"
                              />
                              <span className="text-xs font-semibold text-text font-mono block capitalize">
                                {p.replace(/_/g, " ")}
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  <div className="flex gap-3 justify-end pt-4 border-t border-border/40 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditOpen(false)}
                      disabled={busy}
                      className="h-10 px-4 rounded-lg border border-border bg-bg hover:bg-surface text-xs font-semibold text-text-secondary hover:text-text transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      disabled={busy}
                      className="h-10 px-5 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 disabled:opacity-50 transition duration-200 cursor-pointer text-xs"
                    >
                      {busy ? "Saving..." : "Save Changes"}
                    </button>
                  </div>
                </form>
              </motion.div>
            </div>
          </div>
        )}
      </AnimatePresence>

      {/* Role View Details Modal */}
      <AnimatePresence>
        {viewOpen && viewingRole && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => setViewOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-md rounded-2xl border border-border/80 bg-surface-elevated/95 backdrop-blur-xl p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-10 flex flex-col max-h-[80vh]"
            >
              <div className="flex items-center justify-between pb-3 border-b border-border/40 mb-4">
                <div className="flex items-center gap-2">
                  <h3 className="text-base font-bold text-text capitalize">{viewingRole.name} Details</h3>
                  {["admin", "analyst", "compliance", "user"].includes(viewingRole.name) && (
                    <Badge tone="primary">System Role</Badge>
                  )}
                </div>
                <button
                  onClick={() => setViewOpen(false)}
                  className="text-text-muted hover:text-text p-1 rounded-lg hover:bg-surface/50 transition cursor-pointer"
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <line x1="18" y1="6" x2="6" y2="18" />
                    <line x1="6" y1="6" x2="18" y2="18" />
                  </svg>
                </button>
              </div>

              <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                <div>
                  <span className="text-[10px] font-bold text-text-muted/65 uppercase tracking-wide block mb-1">
                    Description
                  </span>
                  <p className="text-sm text-text-secondary leading-relaxed">
                    {viewingRole.description || "No description provided."}
                  </p>
                </div>

                <div>
                  <span className="text-[10px] font-bold text-text-muted/65 uppercase tracking-wide block mb-2">
                    Granted Permissions ({viewingRole.permissions.length})
                  </span>
                  {viewingRole.permissions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 max-h-[250px] overflow-y-auto pr-1">
                      {viewingRole.permissions.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-bg text-text-secondary border border-border/60 capitalize"
                        >
                          {p.replace(/_/g, " ")}
                        </span>
                      ))}
                    </div>
                  ) : (
                    <span className="text-xs text-text-muted italic block">
                      No permissions granted.
                    </span>
                  )}
                </div>
              </div>

              <div className="flex justify-end pt-4 border-t border-border/40 mt-6">
                <button
                  onClick={() => setViewOpen(false)}
                  className="h-10 px-5 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 transition text-xs cursor-pointer"
                >
                  Close
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Role Deletion Confirm Modal */}
      <AnimatePresence>
        {deleteOpen && deletingRole && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2 }}
              onClick={() => !busy && setDeleteOpen(false)}
              className="fixed inset-0 bg-[#030712]/75 backdrop-blur-sm cursor-pointer"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 10 }}
              className="relative w-full max-w-sm rounded-2xl border border-border/80 bg-surface-elevated/95 backdrop-blur-xl p-6 shadow-[0_25px_50px_-12px_rgba(0,0,0,0.5)] z-10"
            >
              <div className="flex items-center gap-3 mb-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-danger/10 text-danger border border-danger/20">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                    <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/>
                    <line x1="12" y1="9" x2="12" y2="13"/>
                    <line x1="12" y1="17" x2="12.01" y2="17"/>
                  </svg>
                </div>
                <div>
                  <h3 className="text-base font-bold text-text">Delete Custom Role</h3>
                  <p className="text-xs text-text-muted">This action is permanent.</p>
                </div>
              </div>

              {error && (
                <div className="text-xs text-danger bg-danger/10 border border-danger/20 p-2.5 rounded-lg mb-3">
                  {error}
                </div>
              )}

              <p className="text-xs text-text-secondary leading-relaxed mb-5">
                Are you sure you want to delete the custom role <span className="font-semibold text-text capitalize">"{deletingRole.name}"</span>? Any staff members currently assigned this role will prevent this action.
              </p>

              <div className="flex gap-3 justify-end">
                <button
                  onClick={() => setDeleteOpen(false)}
                  disabled={busy}
                  className="h-10 px-4 rounded-lg border border-border bg-bg hover:bg-surface text-xs font-semibold text-text-secondary hover:text-text transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  onClick={handleDeleteRoleConfirm}
                  disabled={busy}
                  className="h-10 px-4 rounded-lg bg-danger text-white font-bold hover:bg-danger/80 active:scale-98 transition text-xs cursor-pointer"
                >
                  {busy ? "Deleting..." : "Delete Role"}
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
