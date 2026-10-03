-- Corregir la función de cálculo de días laborables para que no cuente un día extra
CREATE OR REPLACE FUNCTION calculate_working_days(start_date DATE, end_date DATE)
RETURNS INTEGER AS $$
DECLARE
  days INTEGER := 0;
  check_date DATE := start_date;
BEGIN
  -- Iterar desde start_date hasta end_date (inclusive)
  WHILE check_date <= end_date LOOP
    -- Contar solo días de lunes a viernes (1-5)
    -- DOW: 0=domingo, 1=lunes, 2=martes, 3=miércoles, 4=jueves, 5=viernes, 6=sábado
    IF EXTRACT(DOW FROM check_date) BETWEEN 1 AND 5 THEN
      days := days + 1;
    END IF;
    check_date := check_date + 1;
  END LOOP;
  RETURN days;
END;
$$ LANGUAGE plpgsql;

-- Comentario: La función cuenta correctamente incluyendo ambos días (inicio y fin)
-- Por ejemplo: Lunes a Viernes = 5 días laborables (correcto)
-- El problema estaba en el frontend que contaba un día extra
