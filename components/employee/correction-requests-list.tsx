"use client"

import { useEffect, useState } from "react"
import { createClient } from "@/lib/supabase/client"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Clock, FileEdit, Loader2 } from "lucide-react"
import { formatInTimeZone } from "date-fns-tz"
import { es } from "date-fns/locale"

interface CorrectionRequestsListProps {
  userId: string
  companyId: string
  refreshTrigger?: number
}

export function CorrectionRequestsList({ userId, companyId, refreshTrigger }: CorrectionRequestsListProps) {
  const supabase = createClient()
  const [loading, setLoading] = useState(true)
  const [requests, setRequests] = useState<any[]>([])

  const loadRequests = async () => {
    try {
      const { data, error } = await supabase
        .from("time_record_correction_requests")
        .select(`
          *,
          work_center:work_centers!requested_work_center_id(name)
        `)
        .eq("user_id", userId)
        .eq("company_id", companyId)
        .order("created_at", { ascending: false })

      if (error) throw error

      if (data && data.length > 0) {
        const reviewerIds = data.filter((req) => req.reviewed_by).map((req) => req.reviewed_by)

        if (reviewerIds.length > 0) {
          const { data: reviewers } = await supabase.from("profiles").select("id, full_name").in("id", reviewerIds)

          const reviewerMap = new Map(reviewers?.map((r) => [r.id, r]) || [])
          data.forEach((req) => {
            if (req.reviewed_by) {
              req.reviewer = reviewerMap.get(req.reviewed_by)
            }
          })
        }
      }

      setRequests(data || [])
    } catch (err) {
      console.error("[v0] Error cargando solicitudes:", err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadRequests()
  }, [userId, companyId, refreshTrigger])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case "pending":
        return (
          <Badge variant="outline" className="bg-yellow-50 text-yellow-700 border-yellow-200">
            Pendiente
          </Badge>
        )
      case "approved":
        return (
          <Badge variant="outline" className="bg-green-50 text-green-700 border-green-200">
            Aprobada
          </Badge>
        )
      case "rejected":
        return (
          <Badge variant="outline" className="bg-red-50 text-red-700 border-red-200">
            Rechazada
          </Badge>
        )
      case "cancelled":
        return (
          <Badge variant="outline" className="bg-gray-50 text-gray-700 border-gray-200">
            Cancelada
          </Badge>
        )
      default:
        return null
    }
  }

  const getCorrectionTypeLabel = (type: string) => {
    switch (type) {
      case "missing_clock_in":
        return "Falta entrada"
      case "missing_clock_out":
        return "Falta salida"
      case "wrong_time":
        return "Hora incorrecta"
      case "missing_entire_record":
        return "Falta registro completo"
      default:
        return type
    }
  }

  if (loading) {
    return (
      <Card className="p-6">
        <div className="flex items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      </Card>
    )
  }

  if (requests.length === 0) {
    return (
      <Card className="p-6">
        <div className="text-center text-sm text-muted-foreground">
          <FileEdit className="mx-auto h-8 w-8 mb-2 opacity-50" />
          <p>No tienes solicitudes de corrección</p>
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-3">
      {requests.map((request) => (
        <Card key={request.id} className="p-4">
          <div className="flex items-start justify-between mb-3">
            <div className="flex items-center gap-2">
              <div className="flex items-center justify-center h-8 w-8 rounded-full bg-orange-100">
                <FileEdit className="h-4 w-4 text-orange-600" />
              </div>
              <div>
                <p className="font-medium text-sm">{getCorrectionTypeLabel(request.correction_type)}</p>
                <p className="text-xs text-muted-foreground">
                  {formatInTimeZone(
                    new Date(request.requested_clock_in_time || request.created_at),
                    "Europe/Madrid",
                    "d 'de' MMMM, yyyy",
                    { locale: es },
                  )}
                </p>
              </div>
            </div>
            {getStatusBadge(request.status)}
          </div>

          <div className="space-y-2 text-sm">
            {request.requested_clock_in_time && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Entrada:</span>
                <span className="font-medium">
                  {formatInTimeZone(new Date(request.requested_clock_in_time), "Europe/Madrid", "HH:mm")}
                </span>
              </div>
            )}
            {request.requested_clock_out_time && (
              <div className="flex items-center gap-2">
                <Clock className="h-4 w-4 text-muted-foreground" />
                <span className="text-muted-foreground">Salida:</span>
                <span className="font-medium">
                  {formatInTimeZone(new Date(request.requested_clock_out_time), "Europe/Madrid", "HH:mm")}
                </span>
              </div>
            )}
            {request.work_center?.name && <p className="text-muted-foreground">Centro: {request.work_center.name}</p>}
            <div className="pt-2 border-t">
              <p className="text-xs text-muted-foreground mb-1">Motivo:</p>
              <p className="text-sm">{request.reason}</p>
            </div>
            {request.admin_notes && (
              <div className="pt-2 border-t bg-blue-50 -mx-4 -mb-4 mt-2 p-3 rounded-b-lg">
                <p className="text-xs text-blue-600 font-medium mb-1">Respuesta del administrador:</p>
                <p className="text-sm text-blue-900">{request.admin_notes}</p>
                {request.reviewer?.full_name && (
                  <p className="text-xs text-blue-600 mt-1">Por: {request.reviewer.full_name}</p>
                )}
              </div>
            )}
          </div>
        </Card>
      ))}
    </div>
  )
}
