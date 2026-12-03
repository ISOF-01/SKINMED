import { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { mensajeDeError, pacientesApi } from './api';

export type SexoPaciente = 'Femenino' | 'Masculino' | '';

export interface AltaPacienteFormData {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  fechaNacimiento: string;
  sexo: SexoPaciente;
  estadoCivil: string;
  telefonoCelular: string;
  correoElectronico: string;
  ocupacion: string;
  domicilio: string;
  contactoEmergencia: string;
}

interface AlertaState {
  visible: boolean;
  titulo: string;
  mensaje: string;
}

interface AltaPacientePageProps {
  onSalir?: () => void;
  onSiguiente?: (nuevoId: string, data: AltaPacienteFormData) => void;
}

export function AltaPacientePage({
  onSalir,
  onSiguiente,
}: AltaPacientePageProps) {
  const navigate = useNavigate();

  const [formData, setFormData] = useState<AltaPacienteFormData>({
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    fechaNacimiento: '',
    sexo: '',
    estadoCivil: '',
    telefonoCelular: '',
    correoElectronico: '',
    ocupacion: '',
    domicilio: '',
    contactoEmergencia: '',
  });

  const [alerta, setAlerta] = useState<AlertaState>({
    visible: false,
    titulo: 'Campos obligatorios incompletos',
    mensaje: 'Por favor completa los campos marcados con * antes de continuar.',
  });
  const [guardando, setGuardando] = useState(false);

  const fechaHoy = new Date();
  const fechaMaxima = [
    fechaHoy.getFullYear(),
    String(fechaHoy.getMonth() + 1).padStart(2, '0'),
    String(fechaHoy.getDate()).padStart(2, '0'),
  ].join('-');

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>
  ) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (alerta.visible) {
      setAlerta((prev) => ({ ...prev, visible: false }));
    }
  };

  const handleSeleccionarSexo = (sexo: SexoPaciente) => {
    setFormData((prev) => ({ ...prev, sexo }));
    if (alerta.visible) {
      setAlerta((prev) => ({ ...prev, visible: false }));
    }
  };

  const validarFormulario = (): boolean => {
    if (
      !formData.nombres.trim() ||
      !formData.apellidoPaterno.trim() ||
      !formData.fechaNacimiento.trim() ||
      !formData.sexo ||
      !formData.telefonoCelular.trim() ||
      !formData.contactoEmergencia.trim()
    ) {
      setAlerta({
        visible: true,
        titulo: 'Faltan datos obligatorios',
        mensaje:
          'Revisa que Nombre(s), Apellido paterno, Fecha de nacimiento, Sexo, Teléfono celular y Contacto de emergencia estén completos.',
      });
      return false;
    }

    if (formData.fechaNacimiento > fechaMaxima) {
      setAlerta({
        visible: true,
        titulo: 'Fecha de nacimiento inválida',
        mensaje: 'La fecha de nacimiento no puede ser futura.',
      });
      return false;
    }

    if (
      formData.correoElectronico.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.correoElectronico.trim())
    ) {
      setAlerta({
        visible: true,
        titulo: 'Correo electrónico inválido',
        mensaje: 'Ingresa un formato de correo válido (ej. nombre@correo.com).',
      });
      return false;
    }

    return true;
  };

  const handleSalir = () => {
    if (onSalir) {
      onSalir();
      return;
    }
    navigate('/pacientes');
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validarFormulario()) return;

    setGuardando(true);
    try {
      const paciente = await pacientesApi.crear({
        nombre: formData.nombres.trim(),
        apellidos: [formData.apellidoPaterno, formData.apellidoMaterno]
          .map((apellido) => apellido.trim())
          .filter(Boolean)
          .join(' '),
        fecha_nacimiento: formData.fechaNacimiento,
        sexo:
          formData.sexo === 'Femenino'
            ? 'F'
            : formData.sexo === 'Masculino'
              ? 'M'
              : null,
        telefono: formData.telefonoCelular.trim() || null,
        correo: formData.correoElectronico.trim() || null,
        ocupacion: formData.ocupacion.trim() || null,
        domicilio: formData.domicilio.trim() || null,
        contacto_emergencia: formData.contactoEmergencia.trim() || null,
        estado_civil: formData.estadoCivil || null,
      });

      if (onSiguiente) {
        onSiguiente(String(paciente.id), formData);
        return;
      }
      navigate(`/pacientes/${paciente.id}/historia-clinica`, {
        state: { paciente: formData },
      });
    } catch (error) {
      setAlerta({
        visible: true,
        titulo: 'No se pudo registrar al paciente',
        mensaje: mensajeDeError(error, 'Inténtalo de nuevo más tarde.'),
      });
    } finally {
      setGuardando(false);
    }
  };

  return (
    <section className="w-full max-w-[1120px] mx-auto space-y-4 font-sans text-gris-900">
      {/* Cabecera de página */}
      <header>
        <h1 className="font-display text-2xl sm:text-[26px] font-bold tracking-tight text-gris-900 leading-tight">
          Alta de Paciente
        </h1>
        <p className="text-xs sm:text-sm text-gris-500 mt-1">
          <span className="sm:hidden block">Completa lo que falta.</span>
          <span className="hidden sm:inline">
            Completa los datos del paciente.{' '}
          </span>
          Los campos con * son obligatorios.
        </p>
      </header>

      <form onSubmit={handleSubmit} noValidate className="space-y-4">
        {/* Tarjeta principal del formulario */}
        <Card className="space-y-5 p-4 sm:p-6">
          {/* Grid responsivo: 2 cols en móvil, 6 cols en tablet/escritorio */}
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-x-4 gap-y-4">
            {/* 1. Nombre(s) * */}
            <div className="col-span-2 sm:col-span-2 order-1">
              <Label htmlFor="nombres" requerido>Nombre(s)</Label>
              <Input
                id="nombres"
                name="nombres"
                type="text"
                value={formData.nombres}
                onChange={handleChange}
                placeholder="María Fernanda"
              />
            </div>

            {/* 2. Apellido paterno * */}
            <div className="col-span-1 sm:col-span-2 order-2">
              <Label htmlFor="apellidoPaterno" requerido>Apellido paterno</Label>
              <Input
                id="apellidoPaterno"
                name="apellidoPaterno"
                type="text"
                value={formData.apellidoPaterno}
                onChange={handleChange}
                placeholder="López"
              />
            </div>

            {/* 3. Apellido materno */}
            <div className="col-span-1 sm:col-span-2 order-3">
              <Label htmlFor="apellidoMaterno">Apellido materno</Label>
              <Input
                id="apellidoMaterno"
                name="apellidoMaterno"
                type="text"
                value={formData.apellidoMaterno}
                onChange={handleChange}
                placeholder="Ruiz"
              />
            </div>

            {/* 4. Fecha de nacimiento * */}
            <div className="col-span-2 sm:col-span-2 order-6 sm:order-4">
              <Label htmlFor="fechaNacimiento" requerido>Fecha de nacimiento</Label>
              <Input
                id="fechaNacimiento"
                name="fechaNacimiento"
                type="date"
                value={formData.fechaNacimiento}
                max={fechaMaxima}
                onChange={handleChange}
              />
            </div>

            {/* 5. SEXO * (píldoras interactivas) */}
            <div className="col-span-1 sm:col-span-2 order-4 sm:order-5">
              <span className="mb-1.5 block text-sm font-semibold text-gris-900">
                Sexo *
              </span>
              <div
                role="group"
                aria-label="Sexo del paciente"
                className="flex flex-wrap items-center gap-2"
              >
                <Button
                  type="button"
                  variant={formData.sexo === 'Femenino' ? 'default' : 'outline'}
                  onClick={() => handleSeleccionarSexo('Femenino')}
                  aria-pressed={formData.sexo === 'Femenino'}
                  className="h-9 rounded-full"
                >
                  {formData.sexo === 'Femenino' && (
                    <span aria-hidden="true" className="text-[11px] font-bold">
                      ✓
                    </span>
                  )}
                  <span>Femenino</span>
                </Button>

                <Button
                  type="button"
                  variant={formData.sexo === 'Masculino' ? 'default' : 'outline'}
                  onClick={() => handleSeleccionarSexo('Masculino')}
                  aria-pressed={formData.sexo === 'Masculino'}
                  className="h-9 rounded-full"
                >
                  {formData.sexo === 'Masculino' && (
                    <span aria-hidden="true" className="text-[11px] font-bold">
                      ✓
                    </span>
                  )}
                  <span>Masculino</span>
                </Button>
              </div>
            </div>

            {/* 6. Estado civil */}
            <div className="col-span-1 sm:col-span-2 order-5 sm:order-6">
              <Label htmlFor="estadoCivil">Estado civil</Label>
              <select
                id="estadoCivil"
                name="estadoCivil"
                value={formData.estadoCivil}
                onChange={handleChange}
                className="w-full rounded-sm border border-gris-300 bg-blanco px-3 py-2 text-xs sm:text-sm text-gris-900 focus:border-azul-600 focus:outline-none"
              >
                <option value="">Selecciona un estado civil</option>
                <option value="Soltera(o)">Soltera(o)</option>
                <option value="Casada(o)">Casada(o)</option>
                <option value="Unión libre">Unión libre</option>
                <option value="Divorciada(o)">Divorciada(o)</option>
                <option value="Viuda(o)">Viuda(o)</option>
              </select>
            </div>

            {/* 7. Teléfono celular * */}
            <div className="col-span-1 sm:col-span-3 lg:col-span-2 order-7">
              <Label htmlFor="telefonoCelular" requerido>Teléfono celular</Label>
              <Input
                id="telefonoCelular"
                name="telefonoCelular"
                type="tel"
                value={formData.telefonoCelular}
                onChange={handleChange}
                placeholder="667 123 4567"
              />
            </div>

            {/* 8. Correo electrónico */}
            <div className="col-span-2 sm:col-span-6 lg:col-span-2 order-9 lg:order-8">
              <Label htmlFor="correoElectronico">Correo electrónico</Label>
              <Input
                id="correoElectronico"
                name="correoElectronico"
                type="email"
                value={formData.correoElectronico}
                onChange={handleChange}
                placeholder="mafer.lopez@correo.com"
              />
            </div>

            {/* 9. Ocupación */}
            <div className="col-span-1 sm:col-span-3 lg:col-span-2 order-8 lg:order-9">
              <Label htmlFor="ocupacion">Ocupación</Label>
              <Input
                id="ocupacion"
                name="ocupacion"
                type="text"
                value={formData.ocupacion}
                onChange={handleChange}
                placeholder="Contadora"
              />
            </div>

            {/* 10. Domicilio */}
            <div className="col-span-2 sm:col-span-6 lg:col-span-3 order-10">
              <Label htmlFor="domicilio">Domicilio</Label>
              <Input
                id="domicilio"
                name="domicilio"
                type="text"
                value={formData.domicilio}
                onChange={handleChange}
                placeholder="Av. Obregón 1234, Col. Centro, Culiacán"
              />
            </div>

            {/* 11. Contacto de emergencia * */}
            <div className="col-span-2 sm:col-span-6 lg:col-span-3 order-11">
              <Label htmlFor="contactoEmergencia" requerido>Contacto de emergencia</Label>
              <Input
                id="contactoEmergencia"
                name="contactoEmergencia"
                type="text"
                value={formData.contactoEmergencia}
                onChange={handleChange}
                placeholder="Ana Ruiz · 667 765 4321"
              />
            </div>
          </div>

          {/* Banner de alerta / error */}
          {alerta.visible && (
            <Callout tipo="aviso" titulo={alerta.titulo}>
              {alerta.mensaje}
            </Callout>
          )}
        </Card>

        {/* Barra inferior de acciones */}
        <div className="rounded-md border border-gris-100 bg-blanco px-4 py-3 sm:px-6 sm:py-3.5 flex items-center justify-between gap-4">
          <Button type="button" variant="outline" onClick={handleSalir}>
            Salir
          </Button>

          <Button type="submit" disabled={guardando}>
            {guardando ? 'Guardando…' : 'Siguiente'}
          </Button>
        </div>
      </form>
    </section>
  );
}

export default AltaPacientePage;