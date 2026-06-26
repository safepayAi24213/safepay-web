"use client";

import { useEffect, useState } from "react";

import { admin, type RoleDTO } from "@/lib/api";
import { Badge } from "@/components/badge";
import { PageHeader } from "@/components/page-header";
import { MotionCard } from "@/components/ui/motion-card";
import { EmptyState } from "@/components/ui/empty-state";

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

  // Modal / Creation State
  const [createOpen, setCreateOpen] = useState(false);
  const [newRoleName, setNewRoleName] = useState("");
  const [newRoleDesc, setNewRoleDesc] = useState("");
  const [selectedPermissions, setSelectedPermissions] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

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

  const handleTogglePermission = (perm: string) => {
    setSelectedPermissions((prev) =>
      prev.includes(perm) ? prev.filter((p) => p !== perm) : [...prev, perm]
    );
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

  return (
    <div>
      <div className="flex items-center justify-between mb-4">
        <PageHeader title="Roles & Permissions" subtitle="Manage dynamic system roles and RBAC permissions." />
        <button
          onClick={() => {
            setCreateOpen(true);
            setError(null);
          }}
          className="flex items-center gap-1.5 px-4 h-10 rounded-lg bg-primary text-[#0B1220] text-sm font-semibold hover:brightness-110 active:scale-98 transition duration-200"
        >
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round">
            <line x1="12" y1="5" x2="12" y2="19" />
            <line x1="5" y1="12" x2="19" y2="12" />
          </svg>
          Create Role
        </button>
      </div>

      {loading && roles.length === 0 ? (
        <div className="py-20 text-center text-text-muted text-sm">
          Loading system roles and permissions...
        </div>
      ) : roles.length === 0 ? (
        <EmptyState
          icon={<KeyIcon />}
          title="No Roles Defined"
          description="Create custom roles to assign permissions to your staff."
        />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {roles.map((r, i) => (
            <MotionCard index={i} key={r.id} interactive={false} className="flex flex-col justify-between overflow-hidden">
              <div className="p-5">
                <div className="flex items-center justify-between mb-2">
                  <h4 className="text-base font-bold text-text capitalize">{r.name}</h4>
                  <Badge tone={r.name === "admin" ? "ai" : "primary"}>
                    {r.permissions.length} perms
                  </Badge>
                </div>
                <p className="text-xs text-text-muted mb-4 h-8 overflow-hidden">
                  {r.description ?? "No description provided."}
                </p>

                <div className="border-t border-border/60 pt-3">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-text-muted block mb-2">
                    Granted Permissions
                  </span>
                  {r.permissions.length > 0 ? (
                    <div className="flex flex-wrap gap-1.5 max-h-[120px] overflow-y-auto pr-1">
                      {r.permissions.map((p) => (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded text-[10px] font-mono bg-surface text-text-secondary border border-border/40"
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
            </MotionCard>
          ))}
        </div>
      )}

      {/* Role Creation Modal */}
      {createOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4">
          <div
            className="fixed inset-0 cursor-pointer"
            onClick={() => {
              if (!busy) setCreateOpen(false);
            }}
          />
          <form
            onSubmit={handleCreateRole}
            className="relative w-full max-w-lg bg-bg-elevated border border-border rounded-xl p-6 shadow-2xl z-10 flex flex-col max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between pb-3 border-b border-border mb-4">
              <h3 className="text-base font-bold text-text">Create Custom Role</h3>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                disabled={busy}
                className="text-text-muted hover:text-text p-1 rounded hover:bg-surface transition"
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
              </button>
            </div>

            {error && (
              <div className="text-xs text-danger bg-danger/10 border border-danger/20 p-3 rounded-lg mb-4">
                {error}
              </div>
            )}

            <div className="space-y-4 flex-1">
              <div>
                <label className="text-xs font-bold text-text-muted block mb-1.5 uppercase tracking-wide">
                  Role Name (e.g. "finance")
                </label>
                <input
                  required
                  value={newRoleName}
                  onChange={(e) => setNewRoleName(e.target.value)}
                  placeholder="Enter role name"
                  disabled={busy}
                  className="h-10 w-full rounded-lg border border-border bg-bg px-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 transition"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted block mb-1.5 uppercase tracking-wide">
                  Role Description
                </label>
                <textarea
                  value={newRoleDesc}
                  onChange={(e) => setNewRoleDesc(e.target.value)}
                  placeholder="Enter what this role represents in the system"
                  disabled={busy}
                  rows={2}
                  className="w-full rounded-lg border border-border bg-bg p-3 text-sm text-text outline-none placeholder:text-text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 transition"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-text-muted block mb-2 uppercase tracking-wide">
                  Select Permissions
                </label>
                <div className="border border-border/80 rounded-lg divide-y divide-border/60 max-h-[220px] overflow-y-auto pr-1 bg-bg bg-opacity-40">
                  {systemPermissions.map((p) => {
                    const checked = selectedPermissions.includes(p);
                    return (
                      <label
                        key={p}
                        className="flex items-start gap-3 px-3 py-2.5 cursor-pointer hover:bg-surface/40 transition select-none"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleTogglePermission(p)}
                          className="mt-0.5 rounded border-border text-primary focus:ring-primary/30"
                        />
                        <div>
                          <span className="text-xs font-semibold text-text font-mono block capitalize">
                            {p.replace(/_/g, " ")}
                          </span>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex gap-3 justify-end pt-4 border-t border-border mt-6">
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                disabled={busy}
                className="h-10 px-4 rounded-lg border border-border text-text font-semibold hover:bg-surface transition"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-10 px-5 rounded-lg bg-primary text-[#0B1220] font-bold hover:brightness-110 active:scale-98 disabled:opacity-50 transition duration-200"
              >
                {busy ? "Creating..." : "Save Custom Role"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
