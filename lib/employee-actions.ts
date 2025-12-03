import { createClient } from './supabase/client'

// Función para desactivar empleados
export async function deactivateEmployee(employeeId: string, employeeEmail: string) {
  const supabase = createClient()
  
  try {
    const { error } = await supabase
      .from('profiles')
      .update({ 
        is_active: false,
        deactivated_at: new Date().toISOString()
      })
      .eq('id', employeeId)

    if (error) throw error
    
    console.log("Employee deactivated successfully:", employeeEmail)
    return { success: true }
    
  } catch (error) {
    console.error('Error deactivating employee:', error)
    return { success: false, error }
  }
}

// Función para obtener empleados activos
export async function getActiveEmployees(companyId: string) {
  const supabase = createClient()
  
  const { data, error } = await supabase
    .from('profiles')
    .select('*')
    .eq('company_id', companyId)
    .eq('is_active', true)
    .eq('role', 'employee')
    .order('full_name')

  if (error) throw error
  return data || []
}

// Función para obtener el company_id del usuario actual
export async function getCurrentUserCompany() {
  const supabase = createClient()
  
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error("Usuario no autenticado")

  const { data: profile } = await supabase
    .from('profiles')
    .select('company_id')
    .eq('id', user.id)
    .single()

  if (!profile) throw new Error("Perfil no encontrado")
  
  return profile.company_id
}
