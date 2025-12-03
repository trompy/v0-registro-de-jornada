"use client"

import type React from "react"

import { useState } from "react"
import { createEmployeeClient } from "@/lib/supabase/create-employee-client"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { User, Key } from "lucide-react"

interface ManualEmployeeFormProps {
  onSuccess: () => void
}

export function ManualEmployeeForm({ onSuccess }: ManualEmployeeFormProps) {
  const [formData, setFormData] = useState({
    full_name: "",
    email: "",
    password: "",
    confirm_password: "",
    role: "employee" as "employee" | "admin",
  })
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState("")

  const generateRandomPassword = () => {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789!@#$%^&*"
    let password = ""
    for (let i = 0; i < 12; i++) {
      password += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setFormData((prev) => ({ ...prev, password, confirm_password: password }))
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError("")

    // Validaciones
    if (!formData.full_name.trim()) {
      setError("El nombre completo es requerido")
      return
    }

    if (!formData.email.trim()) {
      setError("El email es requerido")
      return
    }

    if (!formData.password) {
      setError("La contraseña es requerida")
      return
    }

    if (formData.password.length < 6) {
      setError("La contraseña debe tener al menos 6 caracteres")
      return
    }

    if (formData.password !== formData.confirm_password) {
      setError("Las contraseñas no coinciden")
      return
    }

    setIsLoading(true)

    try {
      const result = await createEmployeeClient(
        formData.email.trim(),
        formData.password,
        formData.full_name.trim(),
        formData.role,
      )

      if (!result.success) {
        throw new Error(result.error || "Error al crear el empleado")
      }

      console.log("[v0] Empleado creado exitosamente:", result.userId)

      // Reset form
      setFormData({
        full_name: "",
        email: "",
        password: "",
        confirm_password: "",
        role: "employee",
      })

      onSuccess()
      alert("Empleado creado exitosamente.")
    } catch (error: any) {
      console.error("[v0] Error creating employee:", error)
      setError(error.message || "Error al crear el empleado")
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="full_name">Nombre Completo *</Label>
        <Input
          id="full_name"
          value={formData.full_name}
          onChange={(e) => setFormData((prev) => ({ ...prev, full_name: e.target.value }))}
          placeholder="Juan Pérez García"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Correo Electrónico *</Label>
        <Input
          id="email"
          type="email"
          value={formData.email}
          onChange={(e) => setFormData((prev) => ({ ...prev, email: e.target.value }))}
          placeholder="empleado@empresa.com"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="role">Rol *</Label>
        <Select
          value={formData.role}
          onValueChange={(value) => setFormData((prev) => ({ ...prev, role: value })) as any}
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

      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Contraseña *</Label>
          <Button type="button" variant="outline" size="sm" onClick={generateRandomPassword}>
            <Key className="h-3 w-3 mr-1" />
            Generar
          </Button>
        </div>
        <Input
          id="password"
          type="password"
          value={formData.password}
          onChange={(e) => setFormData((prev) => ({ ...prev, password: e.target.value })) as any}
          placeholder="Mínimo 6 caracteres"
          required
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm_password">Confirmar Contraseña *</Label>
        <Input
          id="confirm_password"
          type="password"
          value={formData.confirm_password}
          onChange={(e) => setFormData((prev) => ({ ...prev, confirm_password: e.target.value })) as any}
          placeholder="Repite la contraseña"
          required
        />
      </div>

      {error && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-lg">
          <p className="text-sm text-red-800">{error}</p>
        </div>
      )}

      <Button type="submit" className="w-full" disabled={isLoading}>
        <User className="h-4 w-4 mr-2" />
        {isLoading ? "Creando empleado..." : "Crear Empleado"}
      </Button>

      <div className="p-3 bg-blue-50 border border-blue-200 rounded-lg">
        <p className="text-sm text-blue-800">
          <strong>Nota:</strong> El empleado recibirá un email para confirmar su cuenta y podrá cambiar su contraseña.
        </p>
      </div>
    </form>
  )
}
