-- Author(s): Kaitlyn Clevidence 
-- Start date: 2026-11-28
-- Last updated: 2026-11-28
-- P5: MVP
-- Purpose: fills the trauma_causes dropdown (NoC = Trauma)

SET NAMES utf8mb4;

INSERT INTO trauma_causes (code, name_en, name_es) VALUES
    ('assault',         'Assault',            'Asalto'),
    ('motor_vehicle',   'Motor vehicle',      'Vehículo de motor'),
    ('bicycle',         'Bicycle',            'Bicicleta'),
    ('boat',            'Boat',               'Barco'),
    ('drowning',        'Drowning',           'Ahogamiento'),             
    ('electrical',      'Electrical',         'Eléctrico'),
    ('explosion',       'Explosion',          'Explosión'),
    ('fall',            'Fall',               'Caída'),
    ('fire',            'Fire',               'Fuego'),
    ('gun',             'Gun shot',           'Disparo'),                 
    ('tools',           'Tools',              'Herramientas'),
    ('stabbing',        'Stabbing',           'Apuñalamiento'),           
    ('object_struck',   'Struck by object',   'Golpeado por un objeto'),  
    ('toxic_substance', 'Toxic substance',    'Sustancia tóxica'),
    ('other_vehicle',   'Other vehicle',      'Otro vehículo'),
    ('industrial_accident',         'Industrial accident',        'Accidente industrial'),
    ('motorcycle_accident',         'Motorcycle accident',        'Accidente de moto'),
    ('atv_accident',                'ATV accident',               'Accidente de ATV / cuatrimoto'),
    ('aircraft_accident',           'Aircraft accident',          'Accidente de avión'),
    ('pedestrian_struck_by_vehicle','Pedestrian hit by vehicle',  'Peatón atropellado por un vehículo');
