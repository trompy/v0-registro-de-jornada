import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://hvprrajzvzsgmrfitmbb.supabase.co'
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || ''

export async function POST(request: Request) {
  try {
    const supabase = await createClient()
    const body = await request.json()
    
    // Soporte para ambos formatos: el nuevo con adminIds y el antiguo
    const { 
      adminIds, 
      employeeId, 
      employeeName, 
      action, 
      timestamp,
      type,
      workCenterName,
      clockTime,
      hoursWorked
    } = body
    
    // Obtener IDs de administradores
    let userIds: string[] = []
    
    if (adminIds && Array.isArray(adminIds) && adminIds.length > 0) {
      // Formato nuevo: adminIds viene directamente
      userIds = adminIds
    } else {
      // Formato antiguo: obtener todos los administradores
      const { data: admins, error: adminsError } = await supabase
        .from('users')
        .select('id')
        .eq('role', 'admin')
      
      if (adminsError || !admins || admins.length === 0) {
        return NextResponse.json({ 
          success: false, 
          message: 'No hay administradores encontrados' 
        })
      }
      
      userIds = admins.map(admin => admin.id)
    }
    
    if (userIds.length === 0) {
      return NextResponse.json({ 
        success: false, 
        message: 'No hay administradores para notificar' 
      })
    }

    // Preparar mensaje de notificación
    let title = 'Fichaje registrado'
    let body_text = ''
    
    if (type && employeeName && workCenterName && clockTime) {
      // Formato nuevo desde notification_queue
      const actionText = type === 'clock_in' ? 'entrada' : 'salida'
      title = `Fichaje de ${actionText}`
      body_text = `${employeeName} ha fichado ${actionText} en ${workCenterName} a las ${clockTime}`
      if (hoursWorked) {
        body_text += ` (${hoursWorked} horas)`
      }
    } else if (employeeName && action && timestamp) {
      // Formato antiguo
      const actionText = action === 'clock_in' ? 'entrada' : 'salida'
      title = `Fichaje de ${actionText}`
      body_text = `${employeeName} ha fichado ${actionText} a las ${new Date(timestamp).toLocaleTimeString('es-ES')}`
    } else {
      return NextResponse.json({ 
        success: false, 
        message: 'Datos insuficientes para crear la notificación' 
      }, { status: 400 })
    }

    // Llamar a la Edge Function send-fcm-notification
    const edgeFunctionUrl = `${SUPABASE_URL}/functions/v1/send-fcm-notification`
    
    const response = await fetch(edgeFunctionUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY || ''}`
      },
      body: JSON.stringify({
        userIds,
        title,
        body: body_text,
        data: {
          type: type || 'employee_clock',
          action: action || type,
          employeeId: employeeId || '',
          employeeName: employeeName || '',
          timestamp: timestamp || clockTime || new Date().toISOString(),
          workCenterName: workCenterName || ''
        }
      })
    })

    if (!response.ok) {
      const errorText = await response.text()
      console.error('[v0] Error llamando a Edge Function:', errorText)
      return NextResponse.json({ 
        success: false, 
        error: `Error en Edge Function: ${errorText}` 
      }, { status: response.status })
    }

    const result = await response.json()
    
    return NextResponse.json({ 
      success: true,
      sent: result.sent || 0,
      failed: result.failed || 0
    })
  } catch (error) {
    console.error('[v0] Error en notify-admin-clock:', error)
    return NextResponse.json({ 
      success: false, 
      error: error instanceof Error ? error.message : 'Error desconocido' 
    }, { status: 500 })
  }
}
