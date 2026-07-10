import { useState } from "react"
import { Link } from "wouter"
import { format } from "date-fns"
import {
  useListUsers, useApproveUser, useRejectUser, getListUsersQueryKey,
  useListRoles, useCreateRole, useUpdateRole, useDeleteRole, getListRolesQueryKey,
  useAssignUserRole,
} from "@workspace/api-client-react"
import { useQueryClient } from "@tanstack/react-query"
import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Badge } from "@/components/ui/badge"
import { AuthGuard } from "@/components/auth-guard"
import { ArrowLeft, ShieldAlert, Check, X, Plus, Pencil, Trash2 } from "lucide-react"
import type { Role } from "@workspace/api-client-react"

const ALL_PERMISSIONS = [
  { key: "manage_channels", label: "Manage Channels" },
  { key: "manage_roles", label: "Manage Roles" },
  { key: "kick_members", label: "Kick Members" },
  { key: "pin_messages", label: "Pin Messages" },
  { key: "manage_messages", label: "Manage Messages" },
]

type Tab = "access" | "roles" | "operatives"

interface RoleFormState {
  name: string
  color: string
  permissions: string[]
}

const DEFAULT_ROLE_FORM: RoleFormState = { name: "", color: "#6366f1", permissions: [] }

function AdminContent() {
  const queryClient = useQueryClient()
  const [tab, setTab] = useState<Tab>("access")
  const [statusFilter, setStatusFilter] = useState("all")
  const [roleForm, setRoleForm] = useState<RoleFormState>(DEFAULT_ROLE_FORM)
  const [editingRoleId, setEditingRoleId] = useState<number | null>(null)
  const [showRoleForm, setShowRoleForm] = useState(false)

  const { data: users, isLoading: usersLoading } = useListUsers()
  const { data: roles, isLoading: rolesLoading } = useListRoles()
  const approveUser = useApproveUser()
  const rejectUser = useRejectUser()
  const createRole = useCreateRole()
  const updateRole = useUpdateRole()
  const deleteRole = useDeleteRole()
  const assignUserRole = useAssignUserRole()

  // --- Access Control ---
  const handleApprove = (id: number) => {
    approveUser.mutate({ id }, {
      onSuccess: (u) => queryClient.setQueryData(getListUsersQueryKey(), (old: any) =>
        old ? old.map((x: any) => x.id === id ? u : x) : old)
    })
  }
  const handleReject = (id: number) => {
    rejectUser.mutate({ id }, {
      onSuccess: (u) => queryClient.setQueryData(getListUsersQueryKey(), (old: any) =>
        old ? old.map((x: any) => x.id === id ? u : x) : old)
    })
  }

  const filteredUsers = users?.filter(u => statusFilter === "all" || u.status === statusFilter)
  const pendingCount = users?.filter(u => u.status === "pending").length ?? 0

  // --- Roles ---
  const togglePerm = (perm: string) => {
    setRoleForm(f => ({
      ...f,
      permissions: f.permissions.includes(perm)
        ? f.permissions.filter(p => p !== perm)
        : [...f.permissions, perm]
    }))
  }

  const openCreateRole = () => {
    setEditingRoleId(null)
    setRoleForm(DEFAULT_ROLE_FORM)
    setShowRoleForm(true)
  }

  const openEditRole = (role: Role) => {
    setEditingRoleId(role.id)
    setRoleForm({ name: role.name, color: role.color || "#6366f1", permissions: role.permissions ?? [] })
    setShowRoleForm(true)
  }

  const handleSaveRole = (e: React.FormEvent) => {
    e.preventDefault()
    if (!roleForm.name.trim()) return
    if (editingRoleId) {
      updateRole.mutate(
        { id: editingRoleId, data: roleForm },
        {
          onSuccess: (r) => {
            queryClient.setQueryData(getListRolesQueryKey(), (old: any) =>
              old ? old.map((x: any) => x.id === r.id ? r : x) : old)
            setShowRoleForm(false)
          }
        }
      )
    } else {
      createRole.mutate(
        { data: roleForm },
        {
          onSuccess: (r) => {
            queryClient.setQueryData(getListRolesQueryKey(), (old: any) =>
              old ? [...old, r] : [r])
            setShowRoleForm(false)
          }
        }
      )
    }
  }

  const handleDeleteRole = (role: Role) => {
    if (!window.confirm(`Delete role "${role.name}"?`)) return
    deleteRole.mutate(
      { id: role.id },
      {
        onSuccess: () => queryClient.setQueryData(getListRolesQueryKey(), (old: any) =>
          old ? old.filter((x: any) => x.id !== role.id) : old)
      }
    )
  }

  const handleAssignRole = (userId: number, roleId: number | null) => {
    assignUserRole.mutate(
      { id: userId, data: { roleId } },
      {
        onSuccess: (u) => queryClient.setQueryData(getListUsersQueryKey(), (old: any) =>
          old ? old.map((x: any) => x.id === userId ? u : x) : old)
      }
    )
  }

  const tabClass = (t: Tab) =>
    `px-4 py-2 text-xs font-mono font-bold tracking-wider transition-colors ${tab === t
      ? "bg-foreground text-background"
      : "text-muted-foreground hover:text-foreground"}`

  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col font-sans">
      {/* Header */}
      <header className="h-16 border-b border-border bg-card flex items-center px-6 justify-between flex-shrink-0">
        <div className="flex items-center gap-4">
          <Link href="/">
            <Button variant="ghost" size="icon" className="rounded-none -ml-2 hover:bg-muted">
              <ArrowLeft className="w-4 h-4" />
            </Button>
          </Link>
          <div className="flex items-center gap-2 font-mono font-bold tracking-widest text-sm">
            <ShieldAlert className="w-4 h-4" />
            ADMIN_CONSOLE
          </div>
        </div>
        <div className="text-xs font-mono text-muted-foreground flex gap-4">
          <span>OPERATIVES: {users?.length ?? 0}</span>
          <span className="text-foreground">PENDING: {pendingCount}</span>
        </div>
      </header>

      {/* Tabs */}
      <div className="flex items-center border-b border-border bg-card px-6 gap-0 flex-shrink-0">
        <button onClick={() => setTab("access")} className={tabClass("access")}>ACCESS CONTROL</button>
        <button onClick={() => setTab("roles")} className={tabClass("roles")}>ROLES</button>
        <button onClick={() => setTab("operatives")} className={tabClass("operatives")}>OPERATIVES</button>
      </div>

      <main className="flex-1 overflow-auto p-6 max-w-6xl w-full mx-auto">

        {/* ── ACCESS CONTROL TAB ── */}
        {tab === "access" && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Access Control</h1>
                <p className="text-sm text-muted-foreground font-mono mt-1">Manage operative clearance and system access.</p>
              </div>
              <div className="flex items-center bg-card border border-border p-1">
                {["all", "pending", "approved"].map(f => (
                  <button
                    key={f}
                    onClick={() => setStatusFilter(f)}
                    className={`px-3 py-1.5 text-xs font-mono font-bold tracking-wider transition-colors ${statusFilter === f ? "bg-foreground text-background" : "text-muted-foreground hover:text-foreground"}`}
                  >
                    {f.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <div className="border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent font-mono text-xs uppercase tracking-wider">
                    <TableHead className="w-[60px]">ID</TableHead>
                    <TableHead>Operative</TableHead>
                    <TableHead>Identifier</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Requested</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersLoading ? (
                    <TableRow><TableCell colSpan={6} className="h-32 text-center text-muted-foreground font-mono text-sm">[ FETCHING... ]</TableCell></TableRow>
                  ) : filteredUsers?.length === 0 ? (
                    <TableRow><TableCell colSpan={6} className="h-32 text-center text-muted-foreground font-mono text-sm">[ NO RECORDS ]</TableCell></TableRow>
                  ) : filteredUsers?.map(user => (
                    <TableRow key={user.id}>
                      <TableCell className="font-mono text-muted-foreground">{String(user.id).padStart(4, "0")}</TableCell>
                      <TableCell className="font-bold">{user.name}</TableCell>
                      <TableCell className="font-mono text-xs">{user.email}</TableCell>
                      <TableCell>
                        <Badge
                          variant={user.status === "approved" ? "default" : user.status === "rejected" ? "destructive" : "secondary"}
                          className="font-mono rounded-none uppercase text-[10px]"
                        >
                          {user.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">
                        {format(new Date(user.createdAt), "yyyy-MM-dd HH:mm")}
                      </TableCell>
                      <TableCell className="text-right">
                        {user.status === "pending" && (
                          <div className="flex justify-end gap-2">
                            <Button size="sm" variant="default" className="h-8 rounded-none px-3 font-mono text-xs font-bold"
                              onClick={() => handleApprove(user.id)} disabled={approveUser.isPending}>
                              <Check className="w-3 h-3 mr-1" /> APPROVE
                            </Button>
                            <Button size="sm" variant="destructive" className="h-8 rounded-none px-3 font-mono text-xs font-bold"
                              onClick={() => handleReject(user.id)} disabled={rejectUser.isPending}>
                              <X className="w-3 h-3 mr-1" /> REJECT
                            </Button>
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* ── ROLES TAB ── */}
        {tab === "roles" && (
          <div className="flex flex-col gap-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-2xl font-bold tracking-tight">Roles</h1>
                <p className="text-sm text-muted-foreground font-mono mt-1">Create and manage permission roles.</p>
              </div>
              <Button onClick={openCreateRole} className="rounded-none font-mono text-xs font-bold">
                <Plus className="w-3 h-3 mr-1" /> NEW ROLE
              </Button>
            </div>

            {/* Role form */}
            {showRoleForm && (
              <div className="border border-border bg-card p-4">
                <div className="text-xs font-mono font-bold text-muted-foreground mb-3">
                  {editingRoleId ? "EDIT ROLE" : "NEW ROLE"}
                </div>
                <form onSubmit={handleSaveRole} className="flex flex-col gap-3">
                  <div className="flex gap-3">
                    <input
                      autoFocus
                      value={roleForm.name}
                      onChange={e => setRoleForm(f => ({ ...f, name: e.target.value }))}
                      placeholder="Role name"
                      className="flex-1 bg-background border border-border px-3 py-2 text-sm font-sans focus:outline-none focus:ring-1 focus:ring-foreground"
                    />
                    <div className="flex items-center gap-2">
                      <label className="text-xs font-mono text-muted-foreground">COLOR</label>
                      <input
                        type="color"
                        value={roleForm.color}
                        onChange={e => setRoleForm(f => ({ ...f, color: e.target.value }))}
                        className="w-10 h-10 border border-border cursor-pointer bg-transparent"
                      />
                    </div>
                  </div>

                  <div>
                    <div className="text-xs font-mono font-bold text-muted-foreground mb-2">PERMISSIONS</div>
                    <div className="flex flex-wrap gap-2">
                      {ALL_PERMISSIONS.map(p => (
                        <label
                          key={p.key}
                          className={`flex items-center gap-1.5 px-2 py-1 border cursor-pointer text-xs font-mono transition-colors ${
                            roleForm.permissions.includes(p.key)
                              ? "border-foreground bg-foreground/10 text-foreground"
                              : "border-border text-muted-foreground hover:border-foreground/40"
                          }`}
                        >
                          <input
                            type="checkbox"
                            className="hidden"
                            checked={roleForm.permissions.includes(p.key)}
                            onChange={() => togglePerm(p.key)}
                          />
                          <Check className={`w-3 h-3 ${roleForm.permissions.includes(p.key) ? "opacity-100" : "opacity-0"}`} />
                          {p.label.toUpperCase()}
                        </label>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <Button type="submit" className="rounded-none font-mono text-xs" disabled={createRole.isPending || updateRole.isPending}>
                      {editingRoleId ? "SAVE CHANGES" : "CREATE ROLE"}
                    </Button>
                    <Button type="button" variant="outline" className="rounded-none font-mono text-xs" onClick={() => setShowRoleForm(false)}>
                      CANCEL
                    </Button>
                  </div>
                </form>
              </div>
            )}

            <div className="border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent font-mono text-xs uppercase tracking-wider">
                    <TableHead>Role</TableHead>
                    <TableHead>Permissions</TableHead>
                    <TableHead className="text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {rolesLoading ? (
                    <TableRow><TableCell colSpan={3} className="h-24 text-center text-muted-foreground font-mono text-sm">[ FETCHING... ]</TableCell></TableRow>
                  ) : roles?.length === 0 ? (
                    <TableRow><TableCell colSpan={3} className="h-24 text-center text-muted-foreground font-mono text-sm">[ NO ROLES — CREATE ONE ]</TableCell></TableRow>
                  ) : roles?.map(role => (
                    <TableRow key={role.id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <div className="w-3 h-3 rounded-full flex-shrink-0" style={{ backgroundColor: role.color }} />
                          <span className="font-bold">{role.name}</span>
                          {role.isDefault && (
                            <Badge variant="outline" className="rounded-none font-mono text-[10px]">DEFAULT</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(role.permissions ?? []).length === 0
                            ? <span className="text-xs text-muted-foreground font-mono">—</span>
                            : (role.permissions ?? []).map(p => (
                                <Badge key={p} variant="outline" className="rounded-none font-mono text-[10px] uppercase">
                                  {ALL_PERMISSIONS.find(x => x.key === p)?.label ?? p}
                                </Badge>
                              ))
                          }
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button size="sm" variant="outline" className="h-7 rounded-none px-2 font-mono text-xs"
                            onClick={() => openEditRole(role)}>
                            <Pencil className="w-3 h-3" />
                          </Button>
                          <Button size="sm" variant="destructive" className="h-7 rounded-none px-2 font-mono text-xs"
                            onClick={() => handleDeleteRole(role)} disabled={role.isDefault}>
                            <Trash2 className="w-3 h-3" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

        {/* ── OPERATIVES TAB ── */}
        {tab === "operatives" && (
          <div className="flex flex-col gap-6">
            <div>
              <h1 className="text-2xl font-bold tracking-tight">Operatives</h1>
              <p className="text-sm text-muted-foreground font-mono mt-1">Assign roles to approved users.</p>
            </div>

            <div className="border border-border bg-card">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent font-mono text-xs uppercase tracking-wider">
                    <TableHead>Operative</TableHead>
                    <TableHead>Identifier</TableHead>
                    <TableHead>System Role</TableHead>
                    <TableHead>Assigned Role</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {usersLoading ? (
                    <TableRow><TableCell colSpan={4} className="h-24 text-center text-muted-foreground font-mono text-sm">[ FETCHING... ]</TableCell></TableRow>
                  ) : users?.filter(u => u.status === "approved").map(user => (
                    <TableRow key={user.id}>
                      <TableCell className="font-bold">{user.name}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">{user.email}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className="font-mono rounded-none uppercase text-[10px]">
                          {user.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <select
                          value={user.roleId ?? ""}
                          onChange={e => handleAssignRole(user.id, e.target.value ? Number(e.target.value) : null)}
                          className="bg-background border border-border px-2 py-1 text-xs font-mono focus:outline-none focus:ring-1 focus:ring-foreground min-w-[120px]"
                          disabled={user.role === "admin"}
                        >
                          <option value="">No role</option>
                          {roles?.map(r => (
                            <option key={r.id} value={r.id}>{r.name}</option>
                          ))}
                        </select>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        )}

      </main>
    </div>
  )
}

export default function Admin() {
  return (
    <AuthGuard requireAdmin={true}>
      <AdminContent />
    </AuthGuard>
  )
}
