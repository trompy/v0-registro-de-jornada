"use client"

import type React from "react"

import { useState } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Users, Plus, Trash2, Edit, Shield, User } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import { useRouter } from "next/navigation"
import { createEmployeeClient } from "@/lib/supabase/create-employee-client"

interface Employee {
  id: string
  email: string
  full_name: string
  role: string
  created_at: string
  dni_nie?: string | null
}

interface EmployeesTabProps {
  employees: Employee[]
  onEmployeeCreated?: () => void
}

export function EmployeesTab({ employees, onEmployeeCreated }: EmployeesTabProps) {
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isEditDialogOpen, setIsEditDialogOpen] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const router = useRouter()

  const [newEmployee, setNewEmployee] = useState({
    email: "",
    password: "",
    fullName: "",
    role: "employee" as "admin" | "employee",
  })

  const handleAddEmployee = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsLoading(true)
    setError(null)

    try {
      console.log("[v0] Llamando a función client-side para crear empleado...")
      const result = await createEmployeeClient(
        newEmployee.email,
        newEmployee.password,
        newEmployee.fullName,
        newEmployee.role,
      )

      if (!result.success) {
        throw new Error(result.error || "Error al crear empleado")
      }

      console.log("[v0] Empleado creado exitosamente con ID:", result.userId)

      setIsAddDialogOpen(false)
      setNewEmployee({ email: "", password: "", fullName: "", role: "employee" })

      await new Promise((resolve) => setTimeout(resolve, 1000))

      if (onEmployeeCreated) {
        console.log("[v0] Recargando lista de empleados...")
        await onEmployeeCreated()
      }

      console.log("[v0] === EMPLEADO CREADO EXITOSAMENTE ===")
    } catch (err) {
      console.error("[v0] === ERROR AL CREAR EMPLEADO ===")
      console.error("[v0]", err)
      setError(err instanceof Error ? err.message : "Error desconocido al crear empleado")
    } finally {
      setIsLoading(false)
    }
  }

  const handleEditEmployee = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingEmployee) return

    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const { error: updateError } = await supabase
        .from("profiles")
        .update({
          full_name: editingEmployee.full_name,
          role: editingEmployee.role,
          dni_nie: (editingEmployee.dni_nie ?? "").trim().toUpperCase() || null,
        })
        .eq("id", editingEmployee.id)

      if (updateError) throw updateError

      setIsEditDialogOpen(false)
      setEditingEmployee(null)
      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al actualizar empleado")
    } finally {
      setIsLoading(false)
    }
  }

  const handleDeleteEmployee = async (employeeId: string) => {
    setIsLoading(true)
    setError(null)

    try {
      const supabase = createClient()

      const { error: deleteError } = await supabase.from("profiles").delete().eq("id", employeeId)

      if (deleteError) throw deleteError

      router.refresh()
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al eliminar empleado")
    } finally {
      setIsLoading(false)
    }
  }

  const formatDate = (dateString: string) => {
    const date = new Date(dateString)
    return date.toLocaleDateString("es-ES", { day: "2-digit", month: "short", year: "numeric" })
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Users className="h-5 w-5 text-green-600" />
              Gestión de Empleados
            </CardTitle>
            <CardDescription>Administra los usuarios del sistema</CardDescription>
          </div>
          <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
            <DialogTrigger asChild>
              <Button className="bg-green-600 hover:bg-green-700">
                <Plus className="mr-2 h-4 w-4" />
                Agregar Empleado
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Agregar Nuevo Empleado</DialogTitle>
                <DialogDescription>Completa los datos del nuevo empleado</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleAddEmployee} className="space-y-4">
                <div className="space-y-2">
                  <Label htmlFor="fullName">Nombre Completo</Label>
                  <Input
                    id="fullName"
                    value={newEmployee.fullName}
                    onChange={(e) => setNewEmployee({ ...newEmployee, fullName: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="email">Correo Electrónico</Label>
                  <Input
                    id="email"
                    type="email"
                    value={newEmployee.email}
                    onChange={(e) => setNewEmployee({ ...newEmployee, email: e.target.value })}
                    required
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="password">Contraseña</Label>
                  <Input
                    id="password"
                    type="password"
                    value={newEmployee.password}
                    onChange={(e) => setNewEmployee({ ...newEmployee, password: e.target.value })}
                    required
                    minLength={6}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="role">Rol</Label>
                  <Select
                    value={newEmployee.role}
                    onValueChange={(value: "admin" | "employee") => setNewEmployee({ ...newEmployee, role: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="employee">Empleado</SelectItem>
                      <SelectItem value="admin">Administrador</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                {error && <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>}
                <div className="flex justify-end gap-2">
                  <Button type="button" variant="outline" onClick={() => setIsAddDialogOpen(false)}>
                    Cancelar
                  </Button>
                  <Button type="submit" disabled={isLoading} className="bg-green-600 hover:bg-green-700">
                    {isLoading ? "Creando..." : "Crear Empleado"}
                  </Button>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </div>
      </CardHeader>
      <CardContent>
        <div className="space-y-3">
          {employees.map((employee) => (
            <div
              key={employee.id}
              className="flex items-center justify-between rounded-lg border bg-card p-4 transition-colors hover:bg-accent/50"
            >
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                    employee.role === "admin" ? "bg-orange-100" : "bg-green-100"
                  }`}
                >
                  {employee.role === "admin" ? (
                    <Shield className="h-6 w-6 text-orange-600" />
                  ) : (
                    <User className="h-6 w-6 text-green-600" />
                  )}
                </div>
                <div>
                  <div className="font-semibold">{employee.full_name}</div>
                  <div className="text-sm text-muted-foreground">{employee.email}</div>
                  <div className="mt-1 flex items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium ${
                        employee.role === "admin" ? "bg-orange-100 text-orange-700" : "bg-green-100 text-green-700"
                      }`}
                    >
                      {employee.role === "admin" ? "Administrador" : "Empleado"}
                    </span>
                    <span className="text-xs text-muted-foreground">Desde {formatDate(employee.created_at)}</span>
                  </div>
                </div>
              </div>
              <div className="flex gap-2">
                <Dialog
                  open={isEditDialogOpen && editingEmployee?.id === employee.id}
                  onOpenChange={setIsEditDialogOpen}
                >
                  <DialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingEmployee(employee)
                        setIsEditDialogOpen(true)
                      }}
                    >
                      <Edit className="h-4 w-4" />
                    </Button>
                  </DialogTrigger>
                  <DialogContent>
                    <DialogHeader>
                      <DialogTitle>Editar Empleado</DialogTitle>
                      <DialogDescription>Actualiza los datos del empleado</DialogDescription>
                    </DialogHeader>
                    {editingEmployee && (
                      <form onSubmit={handleEditEmployee} className="space-y-4">
                        <div className="space-y-2">
                          <Label htmlFor="edit-fullName">Nombre Completo</Label>
                          <Input
                            id="edit-fullName"
                            value={editingEmployee.full_name}
                            onChange={(e) => setEditingEmployee({ ...editingEmployee, full_name: e.target.value })}
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="edit-email">Correo Electrónico</Label>
                          <Input id="edit-email" type="email" value={editingEmployee.email} disabled />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="edit-dni">DNI/NIE (opcional)</Label>
                          <Input
                            id="edit-dni"
                            type="text"
                            placeholder="12345678Z"
                            maxLength={9}
                            value={editingEmployee.dni_nie || ""}
                            onChange={(e) =>
                              setEditingEmployee({
                                ...editingEmployee,
                                dni_nie: e.target.value.toUpperCase(),
                              })
                            }
                          />
                          <p className="text-xs text-muted-foreground">
                            Aparecerá en las hojas de registro de jornada de este empleado.
                          </p>
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="edit-role">Rol</Label>
                          <Select
                            value={editingEmployee.role}
                            onValueChange={(value: "admin" | "employee") =>
                              setEditingEmployee({ ...editingEmployee, role: value })
                            }
                          >
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="employee">Empleado</SelectItem>
                              <SelectItem value="admin">Administrador</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                        {error && (
                          <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
                        )}
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => {
                              setIsEditDialogOpen(false)
                              setEditingEmployee(null)
                            }}
                          >
                            Cancelar
                          </Button>
                          <Button type="submit" disabled={isLoading} className="bg-green-600 hover:bg-green-700">
                            {isLoading ? "Guardando..." : "Guardar Cambios"}
                          </Button>
                        </div>
                      </form>
                    )}
                  </DialogContent>
                </Dialog>
                <AlertDialog>
                  <AlertDialogTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="text-destructive hover:bg-destructive/10 bg-transparent"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </AlertDialogTrigger>
                  <AlertDialogContent>
                    <AlertDialogHeader>
                      <AlertDialogTitle>¿Eliminar empleado?</AlertDialogTitle>
                      <AlertDialogDescription>
                        Esta acción no se puede deshacer. Se eliminarán todos los registros asociados a este empleado.
                      </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                      <AlertDialogCancel>Cancelar</AlertDialogCancel>
                      <AlertDialogAction
                        onClick={() => handleDeleteEmployee(employee.id)}
                        className="bg-destructive hover:bg-destructive/90"
                      >
                        Eliminar
                      </AlertDialogAction>
                    </AlertDialogFooter>
                  </AlertDialogContent>
                </AlertDialog>
              </div>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
