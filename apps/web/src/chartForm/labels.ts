// Author(s): Kaitlyn Clevidence
// Started: 11-28-2026
// P5: MVP
// Purpose: the English and Spanish name of every field, section and choice on
// the chart form.

import type { Language } from './types'

export interface Label {
  en: string
  es: string
}
const L = (en: string, es: string): Label => ({ en, es })

// ---- fields: [section][field] ----
export const fieldLabels: Record<string, Record<string, Label>> = {
  clinic: {
    intake_time: L('Intake time', 'Hora de ingreso'),
    discharge_time: L('Discharge time', 'Hora de alta'),
    reason_for_visit: L('Reason for visit', 'Motivo de la visita'),
    discharge_instructions: L('Discharge instructions', 'Instrucciones de alta'),
  },
  ambulance: {
    call_category: L('Call category', 'Categoría de la llamada'),
    incident_location: L('Incident location', 'Lugar del incidente'),
    incident_location_type: L('Type of place', 'Tipo de lugar'),
    incident_address: L('Incident address', 'Dirección del incidente'),
    mass_casualty_incident: L('Mass casualty incident', 'Incidente de víctimas masivas'),
    patient_count: L('Patient count', 'Número de pacientes'),
    agencies: L('Other agencies on scene', 'Otras agencias en la escena'),
    disposition: L('Disposition', 'Disposición'),
    unit_number: L('Unit number', 'Número de unidad'),
    triage_color: L('Triage color', 'Color de clasificación'),
    care_level: L('Care level', 'Nivel de cuidado'),
    dispatch_at: L('Dispatch', 'Despacho'),
    enroute_at: L('En route', 'En camino'),
    arrive_scene_at: L('Arrived at scene', 'Llegada a la escena'),
    patient_contact_at: L('Patient contact', 'Contacto con el paciente'),
    depart_scene_at: L('Left the scene', 'Salida de la escena'),
  },
  new_patient: {
    first_name: L('First name', 'Nombre'),
    last_name: L('Last name', 'Apellido'),
    estimated_age: L('Estimated age', 'Edad estimada'),
    age: L('Age', 'Edad'),
    phone: L('Phone', 'Teléfono'),
    email: L('Email', 'Correo electrónico'),
    home_address: L('Home address', 'Domicilio'),
    birth_date: L('Date of birth', 'Fecha de nacimiento'),
    gender: L('Sex', 'Sexo'),
  },
  options: {
    transport: L('Transport', 'Transporte'),
    full_chart: L('Full chart', 'Expediente completo'),
    vehicle_accident: L('Vehicle accident', 'Accidente de vehículo'),
  },
  crew: {
    user_id: L('Crew member', 'Miembro de la tripulación'),
    role_on_call: L('Role on this call', 'Función en esta llamada'),
  },
  vehicle_accident: {
    type: L('Vehicle type', 'Tipo de vehículo'),
    impact: L('Impact', 'Impacto'),
    estimated_speed: L('Estimated speed (mph)', 'Velocidad estimada (mph)'),
    safety_equipment: L('Safety equipment', 'Equipo de seguridad'),
    ejection: L('Ejected from vehicle', 'Expulsado del vehículo'),
  },
  chart_patient_info: {
    weight: L('Weight (kg)', 'Peso (kg)'),
    classification: L('Classification', 'Clasificación'),
    braslow_color: L('Braslow color', 'Color Braslow'),
    history_given_by: L('History given by', 'Historial proporcionado por'),
    history_of_present_illness: L('History of present illness', 'Historia de la enfermedad actual'),
    medication_allergies: L('Medication allergies', 'Alergias a medicamentos'),
    immunizations: L('Immunizations', 'Inmunizaciones'),
    past_medical_history: L('Past medical history', 'Antecedentes médicos'),
    regular_medicines: L('Regular medicines', 'Medicamentos habituales'),
    alcohol_use: L('Alcohol use', 'Consumo de alcohol'),
    drug_use: L('Drug use', 'Consumo de drogas'),
    invasive_airway_indications: L('Indications for an invasive airway', 'Indicaciones de vía aérea invasiva'),
  },
  vitals: {
    recorded_at: L('Time taken', 'Hora de la toma'),
    heart_rate: L('Heart rate (bpm)', 'Frecuencia cardíaca (lpm)'),
    respiratory_rate: L('Respiratory rate', 'Frecuencia respiratoria'),
    systolic_bp: L('Systolic blood pressure', 'Presión arterial sistólica'),
    diastolic_bp: L('Diastolic blood pressure', 'Presión arterial diastólica'),
    spo2: L('SpO2 (%)', 'SpO2 (%)'),
    etco2: L('EtCO2', 'EtCO2'),
    gcs_eyes: L('Glasgow: eyes', 'Glasgow: ojos'),
    gcs_motor: L('Glasgow: motor', 'Glasgow: motor'),
    gcs_verbal: L('Glasgow: verbal', 'Glasgow: verbal'),
    temperature: L('Temperature (°C)', 'Temperatura (°C)'),
    pain: L('Pain (0 to 10)', 'Dolor (0 a 10)'),
    responsiveness: L('Responsiveness (AVPU)', 'Capacidad de respuesta (AVDN)'),
    rass: L('RASS (-5 to +4)', 'RASS (-5 a +4)'),
    mean_arterial_pressure: L('Mean arterial pressure', 'Presión arterial media'),
    bp_method: L('Blood pressure method', 'Método de presión arterial'),
    heart_rate_method: L('Heart rate method', 'Método de frecuencia cardíaca'),
    ecg: L('ECG', 'ECG'),
    blood_glucose: L('Blood glucose (mg/dL)', 'Glucosa en sangre (mg/dL)'),
  },
  medications_given: {
    medication_name: L('Medication', 'Medicamento'),
    dose: L('Dose', 'Dosis'),
    unit: L('Units', 'Unidades'),
    route: L('Route', 'Vía de administración'),
    is_infusion: L('Infusion', 'Infusión'),
    infusion_rate: L('Infusion rate', 'Velocidad de infusión'),
    infusion_rate_unit: L('Infusion rate units', 'Unidades de la velocidad de infusión'),
    infusion_stopped_at: L('Infusion stopped', 'Infusión detenida'),
    given_at: L('Time given', 'Hora de administración'),
    given_by: L('Given by (staff number)', 'Administrado por (número de personal)'),
    ordered_by: L('Authorized by', 'Autorizado por'),
    results: L('Results', 'Resultados'),
    complications: L('Complications', 'Complicaciones'),
  },
  wound_care: {
    injury_occurred_at: L('When the injury happened', 'Cuándo ocurrió la lesión'),
    wound_location: L('Wound location', 'Ubicación de la herida'),
    wound_type: L('Wound type', 'Tipo de herida'),
    wound_size: L('Wound size', 'Tamaño de la herida'),
    wound_treatment: L('Treatment', 'Tratamiento'),
    wound_appearance: L('Appearance', 'Aspecto'),
    suture_location: L('Suture location', 'Ubicación de las suturas'),
    suture_date_placed: L('Sutures placed', 'Suturas colocadas'),
    sutures_removed: L('Sutures removed (number)', 'Suturas retiradas (número)'),
  },
  obstetrics: {
    gravida: L('Gravida', 'Gestas'),
    para: L('Para', 'Partos'),
    abortion: L('Abortions', 'Abortos'),
    due_date: L('Due date', 'Fecha probable de parto'),
    gestation: L('Gestation (weeks)', 'Gestación (semanas)'),
    vaginal_bleeding: L('Vaginal bleeding', 'Sangrado vaginal'),
    contraction_onset: L('Contractions began', 'Inicio de las contracciones'),
    frequency: L('Contraction frequency (minutes apart)', 'Frecuencia de contracciones (minutos)'),
    duration: L('Contraction duration (seconds)', 'Duración de contracciones (segundos)'),
    bag_of_water_ruptured: L('Bag of water ruptured', 'Ruptura de la bolsa de agua'),
    feels_baby_moving: L('Feels the baby moving', 'Siente moverse al bebé'),
    delivery_time: L('Delivery time', 'Hora del parto'),
    placenta_delivered: L('Placenta delivered', 'Placenta expulsada'),
    baby_sex: L('Baby sex', 'Sexo del bebé'),
    born: L('Born', 'Nacimiento'),
    apgar_1min: L('APGAR at 1 minute', 'APGAR al minuto 1'),
    apgar_5min: L('APGAR at 5 minutes', 'APGAR a los 5 minutos'),
    apgar_10min: L('APGAR at 10 minutes', 'APGAR a los 10 minutos'),
  },
  transport: {
    destination: L('Destination', 'Destino'),
    in_transport_at: L('Began transport', 'Inicio del transporte'),
    arrive_destination_at: L('Arrived at hospital', 'Llegada al hospital'),
    transfer_of_care_at: L('Transfer of care', 'Transferencia de cuidado'),
    transferred_to_doctor: L('Doctor transferred to', 'Médico que recibe al paciente'),
  },
  procedures_performed: {
    procedure_code: L('Procedure', 'Procedimiento'),
    performed_at: L('Time performed', 'Hora de realización'),
    performed_by: L('Performed by (staff number)', 'Realizado por (número de personal)'),
    details: L('Details', 'Detalles'),
    notes: L('Notes', 'Notas'),
  },
  fluid_intake_output: {
    kind: L('Fluid', 'Líquido'),
    phase: L('Phase', 'Fase'),
    amount: L('Amount (mL)', 'Cantidad (mL)'),
  },
  physical_exam: {
    region: L('Body region', 'Región del cuerpo'),
    side: L('Side', 'Lado'),
    finding: L('Finding', 'Hallazgo'),
  },
  assessments: {
    pulse_strength: L('Pulse strength', 'Fuerza del pulso'),
    pulse_rate: L('Pulse rhythm', 'Ritmo del pulso'),
    burn_calculation: L('Burn calculation (%)', 'Cálculo de quemaduras (%)'),
    stroke_time: L('Stroke symptoms began', 'Inicio de los síntomas de ictus'),
    stroke_facial_droop: L('Facial droop', 'Caída facial'),
    stroke_arm_drift: L('Arm drift', 'Desviación del brazo'),
    stroke_abnormal_speech: L('Abnormal speech', 'Habla anormal'),
    extra_findings: L('Other findings', 'Otros hallazgos'),
  },
  consent_forms: {
    form_type: L('Form', 'Formulario'),
    language: L('Language of the form', 'Idioma del formulario'),
    signer_name: L("Signer's name", 'Nombre de quien firma'),
    signed_at: L('Signed at', 'Firmado el'),
    text_version: L('Text version', 'Versión del texto'),
    signature_key: L('Signature', 'Firma'),
    witness_name: L("Witness's name", 'Nombre del testigo'),
    witness_signed_at: L('Witness signed at', 'Firma del testigo el'),
    witness_signature_key: L("Witness's signature", 'Firma del testigo'),
  },
}

// ---- sections: the title of each step ----
export const sectionTitles: Record<string, Label> = {
  clinic: L('Clinic visit', 'Visita a la clínica'),
  ambulance: L('Ambulance call', 'Llamada de ambulancia'),
  crew: L('Crew', 'Tripulación'),
  vehicle_accident: L('Vehicle accident', 'Accidente de vehículo'),
  chart_patient_info: L('Patient information', 'Información del paciente'),
  vitals: L('Vital signs', 'Signos vitales'),
  medications_given: L('Medications', 'Medicamentos'),
  wound_care: L('Wound care', 'Cuidado de la herida'),
  obstetrics: L('Obstetrics', 'Obstetricia'),
  transport: L('Transport', 'Transporte'),
  procedures_performed: L('Procedures', 'Procedimientos'),
  fluid_intake_output: L('Intake and output', 'Ingesta y salida'),
  physical_exam: L('Physical exam', 'Examen físico'),
  assessments: L('Assessments', 'Evaluaciones'),
  consent_forms: L('Consent', 'Consentimiento'),
}

// What one row of a many-row section is called ("Add a vitals reading").
export const rowNames: Record<string, Label> = {
  crew: L('crew member', 'miembro de la tripulación'),
  vitals: L('set of vital signs', 'toma de signos vitales'),
  medications_given: L('medication', 'medicamento'),
  procedures_performed: L('procedure', 'procedimiento'),
  fluid_intake_output: L('fluid entry', 'registro de líquidos'),
  physical_exam: L('finding', 'hallazgo'),
  consent_forms: L('form', 'formulario'),
}

// ---- choices: by value, with per-field overrides ----
const shared: Record<string, Label> = {
  // call category and place
  scene: L('Scene', 'Escena'), transfer: L('Transfer', 'Transferencia'),
  home: L('Home', 'Hogar'), street_highway: L('Street or highway', 'Calle o carretera'),
  public_place: L('Public place', 'Lugar público'), workplace: L('Workplace', 'Lugar de trabajo'),
  school: L('School', 'Escuela'), healthcare_facility: L('Healthcare facility', 'Centro de salud'),
  recreation: L('Recreation area', 'Área recreativa'), other: L('Other', 'Otro'),
  // vehicle accident
  auto_into_object: L('Auto into object', 'Auto contra objeto'), auto_into_auto: L('Auto into auto', 'Auto contra auto'),
  motorcycle: L('Motorcycle', 'Motocicleta'), atv: L('ATV', 'Cuatrimoto'), boat: L('Boat', 'Barco'), aviation: L('Aviation', 'Aviación'),
  head_on: L('Head on', 'Frontal'), side: L('Side', 'Lateral'), rear: L('Rear', 'Trasero'), roll_over: L('Roll over', 'Vuelco'),
  none: L('None', 'Ninguno'), seatbelt: L('Seatbelt', 'Cinturón'), helmet: L('Helmet', 'Casco'),
  airbags_deployed: L('Airbags deployed', 'Bolsas de aire desplegadas'),
  protective_clothing: L('Protective clothing', 'Ropa protectora'), life_preserver: L('Life preserver', 'Chaleco salvavidas'),
  // patient information
  adult: L('Adult', 'Adulto'), senior_adult: L('Senior adult', 'Adulto mayor'), pediatric: L('Pediatric', 'Pediátrico'), neonatal: L('Neonatal', 'Neonatal'),
  Gray: L('Gray', 'Gris'), Pink: L('Pink', 'Rosa'), Red: L('Red', 'Rojo'), Yellow: L('Yellow', 'Amarillo'), Purple: L('Purple', 'Morado'),
  White: L('White', 'Blanco'), Blue: L('Blue', 'Azul'), Orange: L('Orange', 'Naranja'), Green: L('Green', 'Verde'),
  patient: L('Patient', 'Paciente'), family: L('Family', 'Familia'),
  // vitals and assessments
  alert: L('Alert', 'Alerta'), verbal: L('Verbal', 'Verbal'), pain: L('Pain', 'Dolor'), unresponsive: L('Unresponsive', 'No responde'),
  normal: L('Normal', 'Normal'), weak: L('Weak', 'Débil'), absent: L('Absent', 'Ausente'), bounding: L('Bounding', 'Saltón'),
  regular: L('Regular', 'Regular'), irregular: L('Irregular', 'Irregular'),
  // obstetrics
  alive: L('Alive', 'Vivo'), dead: L('Dead', 'Muerto'),
  // intake and output
  bleeding: L('Bleeding', 'Sangrado'), 'iv fluids': L('IV fluids', 'Líquidos IV'), 'oral fluids': L('Oral fluids', 'Líquidos orales'), vomit: L('Vomit', 'Vómito'),
  'pre transport': L('Before transport', 'Antes del transporte'), transport: L('During transport', 'Durante el transporte'),
  // physical exam
  skin: L('Skin', 'Piel'), mental: L('Mental', 'Mental'), neurological: L('Neurological', 'Neurológico'), head: L('Head', 'Cabeza'),
  neck: L('Neck', 'Cuello'), chest: L('Chest', 'Tórax'), abdomen: L('Abdomen', 'Abdomen'), pelvis: L('Pelvis', 'Pelvis'), back: L('Back', 'Espalda'),
  upper_arm: L('Upper arm', 'Brazo superior'), lower_arm: L('Lower arm', 'Antebrazo'), hand_wrist: L('Hand or wrist', 'Mano o muñeca'),
  upper_leg: L('Upper leg', 'Muslo'), lower_leg: L('Lower leg', 'Pierna inferior'), ankle_foot: L('Ankle or foot', 'Tobillo o pie'),
  left: L('Left', 'Izquierdo'), right: L('Right', 'Derecho'),
  // consent
  consent: L('Consent', 'Consentimiento'), ama: L('AMA (against medical advice)', 'AMA (contra consejo médico)'),
  en: L('English', 'Inglés'), es: L('Spanish', 'Español'),
  // sex
  F: L('Female', 'Femenino'), M: L('Male', 'Masculino'), X: L('Other', 'Otro'),
}

// where the same value needs a different word in one place
const overrides: Record<string, Record<string, Label>> = {
  'physical_exam.side': { none: L('No side', 'Sin lado') },
  'vehicle_accident.safety_equipment': { none: L('None', 'Ninguno') },
  'vehicle_accident.type': { other: L('Other', 'Otro') },
  'ambulance.call_category': { transfer: L('Transfer', 'Transferencia') },
  'chart_patient_info.history_given_by': { other: L('Other', 'Otro') },
}

export function choiceLabel(section: string, field: string, value: string, language: Language): string {
  const label = overrides[`${section}.${field}`]?.[value] ?? shared[value]
  return label ? label[language] : value
}

// "heart_rate" -> "Heart rate": the fallback when a field has no label yet
export function humanize(name: string): string {
  const spaced = name.replaceAll('_', ' ')
  return spaced.charAt(0).toUpperCase() + spaced.slice(1)
}

export function fieldLabel(section: string, field: string, language: Language): string {
  return fieldLabels[section]?.[field]?.[language] ?? humanize(field)
}

export function sectionTitle(section: string, language: Language): string {
  return sectionTitles[section]?.[language] ?? humanize(section)
}

export function rowName(section: string, language: Language): string {
  return rowNames[section]?.[language] ?? 'row'
}
