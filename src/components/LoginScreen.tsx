import { Lock, LogIn, MessageSquare, ShieldCheck, Users } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

export function LoginScreen() {
  const { firebaseUser, member, authError, signingIn, signInWithGoogle, signOut } = useAuth();

  if (firebaseUser && member && member.status === 'pending') {
    return (
      <div className="min-h-screen bg-[#f4f6f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-700 mb-5">
            <Lock className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Solicitud de acceso pendiente</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Tu cuenta <span className="font-mono text-slate-900">{firebaseUser.email}</span> fue registrada en el directorio de <strong className="font-semibold text-slate-900">TOTAL OBRAS</strong>, pero un Administrador debe aprobar tu ingreso y asignarte un rol operativo antes de acceder al tablero.
          </p>
          <div className="mt-6 pt-5 border-t border-slate-200 flex items-center justify-between gap-4">
            <span className="text-xs text-slate-500">Estado actual: En espera de aprobación</span>
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2 rounded-lg border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (firebaseUser && member && member.status === 'suspended') {
    return (
      <div className="min-h-screen bg-[#f4f6f8] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white border border-slate-200 rounded-xl p-8">
          <div className="w-11 h-11 rounded-lg bg-rose-50 border border-rose-200 flex items-center justify-center text-rose-700 mb-5">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h1 className="text-xl font-bold text-slate-900">Acceso suspendido</h1>
          <p className="mt-2 text-sm text-slate-600 leading-relaxed">
            Tu usuario se encuentra suspendido temporalmente por administración. Comunícate con el responsable del tablero para restaurar tus permisos.
          </p>
          <div className="mt-6 pt-5 border-t border-slate-200 flex justify-end">
            <button
              type="button"
              onClick={signOut}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-sm font-semibold hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              Salir
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] flex items-center justify-center p-6">
      <div className="max-w-4xl w-full grid md:grid-cols-12 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="md:col-span-7 p-8 md:p-10 flex flex-col justify-between bg-slate-900 text-white">
          <div>
            <div className="inline-flex items-center bg-white rounded-lg px-3 py-1.5">
              <img
                src="/assets/aistudio/TOTAL_OBRAS_d6b2a56c.png"
                alt="TOTAL OBRAS"
                referrerPolicy="no-referrer"
                className="h-10 w-auto object-contain"
              />
            </div>
            <h1 className="mt-6 text-3xl font-bold tracking-tight leading-tight text-balance">
              Control operativo de obras en tiempo real para todo tu equipo.
            </h1>
            <p className="mt-3 text-sm text-slate-300 leading-relaxed max-w-md">
              Coordina relevamientos, ingeniería, cimentaciones y montaje con sincronización multiusuario instantánea, chat por canales y permisos granulares por rol.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-3 gap-4 pt-6 border-t border-slate-800">
            <div>
              <Users className="w-4 h-4 text-amber-400 mb-2" />
              <div className="text-sm font-semibold">Kanban Atómico</div>
              <div className="text-xs text-slate-400 mt-0.5">Edición simultánea sin sobrescrituras</div>
            </div>
            <div>
              <MessageSquare className="w-4 h-4 text-amber-400 mb-2" />
              <div className="text-sm font-semibold">Chat en Vivo</div>
              <div className="text-xs text-slate-400 mt-0.5">Canales de equipo y hilos por sitio</div>
            </div>
            <div>
              <ShieldCheck className="w-4 h-4 text-amber-400 mb-2" />
              <div className="text-sm font-semibold">5 Roles RBAC</div>
              <div className="text-xs text-slate-400 mt-0.5">Reglas validadas en servidor</div>
            </div>
          </div>
        </div>

        <div className="md:col-span-5 p-8 md:p-10 flex flex-col justify-center">
          <h2 className="text-xl font-bold text-slate-900">Ingresar al panel</h2>
          <p className="mt-1.5 text-sm text-slate-600">
            Inicia sesión con tu cuenta corporativa de Google para acceder a tus obras asignadas.
          </p>

          {authError && (
            <div className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
              {authError}
            </div>
          )}

          <button
            type="button"
            disabled={signingIn}
            onClick={signInWithGoogle}
            className="mt-6 w-full inline-flex items-center justify-center gap-2.5 px-4 py-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 disabled:opacity-60 text-slate-950 font-bold text-sm transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogIn className="w-4 h-4" />
            {signingIn ? 'Conectando...' : 'Continuar con Google'}
          </button>

          <p className="mt-5 text-xs text-slate-500 leading-relaxed">
            Si recibiste una invitación previa por correo electrónico, tu rol y área técnica se activarán automáticamente al ingresar.
          </p>
        </div>
      </div>
    </div>
  );
}
