import React, { useState } from 'react';
import { useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import { Callout } from '@/components/ui/callout';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { accesoApi, mensajeDeError } from './api';

interface RegistroFormData {
  nombres: string;
  apellidoPaterno: string;
  apellidoMaterno: string;
  cedulaProfesional: string;
  correo: string;
  contrasena: string;
  confirmarContrasena: string;
}

interface AlertState {
  visible: boolean;
  titulo: string;
  mensaje: string;
}

interface RegistroPageProps {
  onSalir?: () => void;
  onSuccess?: (data: RegistroFormData) => void;
}

export const RegistroPage: React.FC<RegistroPageProps> = ({
  onSalir,
  onSuccess,
}) => {
  const navigate = useNavigate();

  const [formData, setFormData] = useState<RegistroFormData>({
    nombres: '',
    apellidoPaterno: '',
    apellidoMaterno: '',
    cedulaProfesional: '',
    correo: '',
    contrasena: '',
    confirmarContrasena: '',
  });

  const [alerta, setAlerta] = useState<AlertState>({
    visible: false,
    titulo: 'Error de validación',
    mensaje: 'Verifica que todos los campos obligatorios estén completos.',
  });

  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));

    if (alerta.visible) {
      setAlerta((prev) => ({ ...prev, visible: false }));
    }
  };

  const validarFormulario = (): boolean => {
    if (
      !formData.nombres.trim() ||
      !formData.apellidoPaterno.trim() ||
      !formData.correo.trim() ||
      !formData.contrasena ||
      !formData.confirmarContrasena
    ) {
      setAlerta({
        visible: true,
        titulo: 'Campos incompletos',
        mensaje: 'Completa tu nombre, correo, contraseña y confirmación.',
      });
      return false;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.correo.trim())) {
      setAlerta({
        visible: true,
        titulo: 'Correo inválido',
        mensaje: 'Ingresa un formato de correo válido.',
      });
      return false;
    }

    if (formData.contrasena.length < 8) {
      setAlerta({
        visible: true,
        titulo: 'Contraseña demasiado corta',
        mensaje: 'La contraseña debe tener al menos 8 caracteres.',
      });
      return false;
    }

    if (formData.contrasena !== formData.confirmarContrasena) {
      setAlerta({
        visible: true,
        titulo: 'Las contraseñas no coinciden',
        mensaje: 'Confirma la contraseña que escribiste.',
      });
      return false;
    }

    return true;
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validarFormulario()) return;

    setIsSubmitting(true);
    try {
      await accesoApi.registrar({
        nombre: [
          formData.nombres,
          formData.apellidoPaterno,
          formData.apellidoMaterno,
        ]
          .map((parte) => parte.trim())
          .filter(Boolean)
          .join(' '),
        correo: formData.correo.trim(),
        contraseña: formData.contrasena,
        cedula_profesional: formData.cedulaProfesional.trim() || undefined,
      });
      if (onSuccess) {
        onSuccess(formData);
        return;
      }
      navigate('/login', { state: { registroExitoso: true } });
    } catch (error) {
      setAlerta({
        visible: true,
        titulo: 'Error al registrar',
        mensaje: mensajeDeError(error),
      });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSalir = () => {
    if (onSalir) {
      onSalir();
      return;
    }
    navigate('/login');
  };

  return (
    <div className="min-h-screen w-full bg-gris-50 flex flex-col items-center justify-start sm:justify-center sm:p-6 font-sans text-gris-900">
      <Card className="min-h-screen w-full overflow-hidden p-0 sm:min-h-0 sm:max-w-[540px]">
        {/* Cabecera SKINMED */}
        <div className="sm:p-3 sm:pb-0">
          <header className="w-full bg-gris-700 py-3.5 px-4 flex items-center justify-center sm:rounded-sm">
            <span className="font-display text-blanco font-bold tracking-wider text-sm sm:text-base select-none">
              SKIN<span className="text-rosa-500">MED</span>
            </span>
          </header>
        </div>

        {/* Formulario */}
        <form
          onSubmit={handleSubmit}
          noValidate
          className="flex-1 flex flex-col justify-between p-5 sm:p-6 space-y-4"
        >
          <div className="space-y-4">
            {/* Nombre(s) */}
            <div>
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

            {/* Apellido Paterno y Materno */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div>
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

              <div>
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
            </div>

            {/* Cédula profesional opcional */}
            <div className="grid grid-cols-2 gap-3 sm:gap-4">
              <div>
                <Label htmlFor="cedulaProfesional">Cédula profesional (opcional)</Label>
                <Input
                  id="cedulaProfesional"
                  name="cedulaProfesional"
                  type="text"
                  inputMode="numeric"
                  value={formData.cedulaProfesional}
                  onChange={handleChange}
                  placeholder="1991558"
                />
              </div>
            </div>

            <div>
              <Label htmlFor="correo" requerido>Correo electrónico</Label>
              <Input
                id="correo"
                name="correo"
                type="email"
                autoComplete="email"
                required
                value={formData.correo}
                onChange={handleChange}
                placeholder="nombre@correo.com"
              />
            </div>

            <div>
              <Label htmlFor="contrasena" requerido>Contraseña</Label>
              <Input
                id="contrasena"
                name="contrasena"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                value={formData.contrasena}
                onChange={handleChange}
                placeholder="Mínimo 8 caracteres"
              />
            </div>

            <div>
              <Label htmlFor="confirmarContrasena" requerido>Confirmar contraseña</Label>
              <Input
                id="confirmarContrasena"
                name="confirmarContrasena"
                type="password"
                autoComplete="new-password"
                required
                value={formData.confirmarContrasena}
                onChange={handleChange}
              />
            </div>

            {/* Banner de alerta / error */}
            {alerta.visible && (
              <Callout tipo="aviso" titulo={alerta.titulo}>
                {alerta.mensaje}
              </Callout>
            )}
          </div>

          {/* Botonera inferior */}
          <div className="pt-3 flex items-center justify-between gap-4">
            <Button type="button" variant="outline" onClick={handleSalir}>
              Salir
            </Button>

            <Button
              type="submit"
              disabled={isSubmitting}
            >
              {isSubmitting ? 'Registrando...' : 'Registrarse'}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
};

export default RegistroPage;