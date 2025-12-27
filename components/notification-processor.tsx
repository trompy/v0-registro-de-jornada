'use client'

import { useEffect, useRef } from 'react'
import { createClient } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'

/**
 * Componente que procesa notificaciones pendientes en la cola
 * Se ejecuta en el lado del cliente y envía las notificaciones push
 * Solo debe renderizarse una vez en la aplicación (en el layout principal)
 */
export function NotificationProcessor() {
  const { toast } = useToast()
  const supabase = createClient()
  const processingRef = useRef(false)

  useEffect(() => {
    let intervalId: NodeJS.Timeout

    const processNotifications = async () => {
      // Evitar procesamiento concurrente
      if (processingRef.current) return
      processingRef.current = true

      try {
        // Obtener notificaciones pendientes (máximo 10 por ciclo)
        const { data: notifications, error } = await supabase
          .from('notification_queue')
          .select('*')
          .eq('processed', false)
          .order('created_at', { ascending: true })
          .limit(10)

        if (error) {
          console.error('[v0] Error al obtener notificaciones:', error)
          return
        }

        if (!notifications || notifications.length === 0) {
          return
        }

        console.log('[v0] Procesando', notifications.length, 'notificaciones pendientes')

        // Procesar cada notificación
        for (const notification of notifications) {
          try {
            // Llamar a la API para enviar la notificación push
            const response = await fetch('/api/notify-admin-clock', {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
              },
              body: JSON.stringify({
                adminIds: notification.admin_ids,
                type: notification.notification_type,
                employeeName: notification.employee_name,
                workCenterName: notification.work_center_name,
                clockTime: notification.clock_time,
                hoursWorked: notification.hours_worked,
              }),
            })

            if (response.ok) {
              // Marcar como procesada
              await supabase
                .from('notification_queue')
                .update({ 
                  processed: true, 
                  processed_at: new Date().toISOString() 
                })
                .eq('id', notification.id)

              console.log('[v0] Notificación enviada:', notification.notification_type, notification.employee_name)
            } else {
              console.error('[v0] Error al enviar notificación:', await response.text())
            }
          } catch (error) {
            console.error('[v0] Error al procesar notificación:', error)
          }

          // Esperar 500ms entre notificaciones para no saturar
          await new Promise(resolve => setTimeout(resolve, 500))
        }
      } catch (error) {
        console.error('[v0] Error en processNotifications:', error)
      } finally {
        processingRef.current = false
      }
    }

    // Procesar cada 10 segundos
    intervalId = setInterval(processNotifications, 10000)

    // Procesar inmediatamente al montar
    processNotifications()

    // Cleanup
    return () => {
      if (intervalId) {
        clearInterval(intervalId)
      }
    }
  }, [supabase, toast])

  // Este componente no renderiza nada visible
  return null
}
