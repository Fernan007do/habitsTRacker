# Hábitos

App web personal para seguir mis hábitos. Next.js 16, Supabase, Tailwind y shadcn/ui.

> Esta guía está pensada para seguirla paso a paso sin ser programador.
> Donde dice "terminal", es la consola (en Linux: la app *Terminal*).

---

## 1. Lo que necesitás tener instalado

- **Node.js 22 o superior**. Para revisarlo, escribí `node -v` en la terminal.
- **Git**.
- Una cuenta en **[supabase.com](https://supabase.com)**, otra en **[vercel.com](https://vercel.com)** y otra en **GitHub**.

---

## 2. Configurar Supabase (una sola vez)

### 2.1 Crear las tablas

1. Entrá a tu proyecto en supabase.com.
2. En el menú de la izquierda, abrí **SQL Editor** y tocá **New query**.
3. Abrí el archivo `supabase/migrations/0001_schema.sql` de este proyecto, copiá **todo** su contenido, pegalo en el editor y tocá **Run**. Tiene que decir *Success*.
4. Repetí lo mismo, **en este orden**, con:
   - `supabase/migrations/0002_rls.sql` (la seguridad: cada fila solo la ves vos)
   - `supabase/migrations/0003_seed.sql` (carga tus hábitos cuando se crea tu usuario)
   - `supabase/migrations/0004_habit_time.sql` (hora sugerida para ordenar el día)
   - `supabase/migrations/0005_calendar_push.sql` (Google Calendar y recordatorio)
   - `supabase/migrations/0006_offline_sessions.sql` (modo sin conexión y meta por sesión)

**Regla general:** cada vez que aparezca un archivo nuevo en `supabase/migrations/`, corrélo una vez en el SQL Editor, siguiendo el número.

Para comprobar que la seguridad quedó activa, corré esto en el SQL Editor. Tiene que devolver **0 filas**:

```sql
select tablename from pg_tables where schemaname = 'public' and not rowsecurity;
```

### 2.2 Crear tu usuario

1. Andá a **Authentication → Users → Add user → Create new user**.
2. Poné tu email y una contraseña segura, y marcá **Auto Confirm User**.
3. Al crearlo, se cargan solos tu perfil, las categorías, los 18 hábitos, las plataformas y los proyectos de ejemplo.
   Para comprobarlo, entrá a **Table Editor → habits**: tienen que aparecer tus hábitos.

**Si los hábitos no aparecieron** (por ejemplo, porque creaste el usuario antes de correr `0003_seed.sql`):
copiá tu *User UID* desde Authentication → Users y corré en el SQL Editor:

```sql
select public.seed_user('PEGÁ-ACÁ-TU-USER-UID');
```

Se puede correr todas las veces que quieras: no duplica nada ni pisa lo que hayas editado.

### 2.3 Cerrar el registro público (importante)

Así nadie más puede crearse una cuenta en tu app:

1. **Authentication → Sign In / Providers** (en algunas versiones: *Authentication → Settings*).
2. Desactivá **Allow new users to sign up**.
3. Guardá.

Para probarlo, cerrá sesión y tratá de registrarte con otro email: tiene que fallar.

### 2.4 Copiar las claves

En **Project Settings → API Keys** (o con el botón **Connect** de arriba) vas a encontrar:

- **Project URL**: algo como `https://abcd1234.supabase.co`
- **Publishable key**: empieza con `sb_publishable_…` (en proyectos viejos se llama *anon key*)

⚠️ La **secret key** (`sb_secret_…`) o *service_role* **no se pone nunca** en una variable que empiece con `NEXT_PUBLIC_`, ni se sube a GitHub.

---

## 3. Correrla en tu compu

```bash
# 1. Instalar dependencias (solo la primera vez)
npm install

# 2. Crear el archivo de configuración
cp .env.example .env.local
```

Abrí `.env.local` con un editor de texto y completá:

```
NEXT_PUBLIC_SUPABASE_URL=https://abcd1234.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxxx
```

```bash
# 3. Arrancar
npm run dev
```

Abrí **http://localhost:3000** y entrá con el email y la contraseña del paso 2.2.

Para probarla desde el celular en la misma red wifi, usá la dirección **Network** que muestra la terminal (por ejemplo `http://192.168.1.20:3000`).

### Comandos útiles

| Comando | Para qué sirve |
|---|---|
| `npm run dev` | Arranca la app en modo desarrollo |
| `npm test` | Corre los tests (fechas, hábitos, formulario) |
| `npm run lint` | Revisa el estilo del código |
| `npm run typecheck` | Revisa los tipos de TypeScript |
| `npm run build` | Compila la versión de producción |

---

## 4. Publicarla en Vercel

1. Subí el proyecto a un repositorio **privado** de GitHub. `.env.local` no se sube, porque está en `.gitignore`.
2. En vercel.com: **Add New → Project** y elegí el repositorio.
3. Antes de tocar *Deploy*, abrí **Environment Variables** y cargá las variables de tu `.env.local`:
   `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`, `CRON_SECRET`, `GOOGLE_CALENDAR_ICS_URL` y, si querés el recordatorio, `NEXT_PUBLIC_VAPID_PUBLIC_KEY` y `VAPID_PRIVATE_KEY` (pasos 5 y 6).
4. Tocá **Deploy**.
5. Las funciones del servidor corren en `iad1` (Washington), al lado de tu base en us-east-1. Ya está configurado en `vercel.json`, no tenés que tocar nada.
6. En Supabase → **Authentication → URL Configuration**, poné en **Site URL** la dirección que te dio Vercel (por ejemplo `https://habitos-tuusuario.vercel.app`).

Cada vez que subas cambios a GitHub, Vercel vuelve a publicar solo.

---

## 5. Google Calendar

La app lee tu calendario con una **dirección secreta iCal** (sin darle acceso a tu cuenta de Google). Los eventos de hoy cuyo título contiene alguna palabra clave de un hábito (Ajustes → Hábitos → editar → *Palabras clave en Google Calendar*) aparecen en Hoy como **Planificado**, con la hora del evento. **Planificado no es hecho**: lo tildás vos. Si no lo tildás, queda pendiente.

1. En Google Calendar (en la compu): **Configuración** → en la izquierda, tu calendario → **Integrar el calendario** → copiá **Dirección secreta en formato iCal**.
2. Pegala en `.env.local` como `GOOGLE_CALENDAR_ICS_URL=...` y en Vercel → Settings → Environment Variables. Es una contraseña: no la compartas ni la subas a GitHub. Si se filtra, en esa misma pantalla tocá **Restablecer** y actualizá la variable.
3. En `.env.local` y en Vercel agregá también:
   - `SUPABASE_SECRET_KEY`: Supabase → Project Settings → API Keys → **Secret key** (`sb_secret_…`).
   - `CRON_SECRET`: una cadena larga al azar. Podés generarla con `openssl rand -hex 32`.
4. Corré la migración `0005_calendar_push.sql` (paso 2.1).

**Cuándo sincroniza:**
- Todos los días a las **07:00 UTC** (04:00 en Argentina y en Paraguay), con un cron de Vercel. En el plan gratis el horario puede correrse dentro de esa hora, así que igual queda listo antes de las 5.
- Si abrís la app y la de hoy todavía no anduvo (no corrió o falló), la hace en ese momento, una sola vez. Si ya anduvo, no vuelve a sincronizar.
- Con el botón **Sincronizar** de Ajustes, cuando cambies el calendario.

La hora de la última sincronización aparece en Ajustes y al pie de la pantalla Hoy. Si algo falla, ahí mismo dice qué pasó.

## 6. Recordatorio de las 21:00 (opcional)

Una notificación a las 21:00 **solo si te falta algo de hoy** (hábitos o el check-in). Llega a cada dispositivo donde lo actives.

1. En la carpeta del proyecto corré `npx web-push generate-vapid-keys`.
2. Copiá la *Public Key* en `NEXT_PUBLIC_VAPID_PUBLIC_KEY` y la *Private Key* en `VAPID_PRIVATE_KEY`, en `.env.local` y en Vercel. La pública puede ir al navegador (así funciona); la privada, nunca.
3. Volvé a publicar en Vercel (Deployments → Redeploy) para que tome las claves.
4. En el celular: Ajustes → **Recordatorio a las 21:00** → activalo y aceptá el permiso. Con «Mandarme una de prueba» comprobás que llegue.

En iPhone las notificaciones solo funcionan con la app **instalada** (paso 7) y abierta desde el ícono. El cron corre a las 00:00 UTC, que son las 21:00 en Argentina y Paraguay; en el plan gratis de Vercel puede llegar unos minutos después.

## 7. Instalarla en el celular

- **iPhone (Safari):** abrí la app → botón **Compartir** → **Agregar a inicio**.
- **Android (Chrome):** menú ⋮ → **Instalar app**.

Se abre a pantalla completa, con su ícono y fondo oscuro, como una app más. Ajustes muestra estas mismas instrucciones mientras no la tengas instalada.

### Sin conexión

Con la app publicada (en `npm run dev` está apagado a propósito), **Hoy** y **Proyectos** abren sin señal con la última copia de tus datos. Podés tildar, cargar minutos, el check-in, el tiempo de pantalla, notas de recaída y avances de proyectos. Arriba aparece «Sin conexión · 3 cambios pendientes». Cuando vuelve la señal, se mandan solos, en orden y sin duplicarse. El Dashboard, Logros, Puntos flacos y Ajustes necesitan conexión.

Si el aviso dice «falta correr la migración 0006», corré ese archivo en el SQL Editor: los cambios quedan guardados en el celular hasta entonces.

---

## 8. Cómo está organizado

```
supabase/migrations/   SQL: tablas, seguridad (RLS) y seed
src/proxy.ts           Si no hay sesión, manda a /login (en Next 16 "middleware" se llama "proxy")
src/app/login/         Pantalla de login
src/app/(app)/         Las 4 secciones: hoy, dashboard, proyectos, ajustes
src/components/        Componentes visuales (ui/ = shadcn)
src/lib/dates.ts       Fechas en tu zona horaria (nunca UTC) + tests
src/lib/habits.ts      Lógica de la pantalla Hoy (puras, con tests)
src/lib/habit-form.ts  Validación del formulario de hábitos + tests
src/lib/stats/         Rachas, mes contra mes, mapa de calor, XP, niveles, logros, insights y puntos flacos (puras, con tests)
src/lib/projects.ts    Ritmo de proyectos: cuánto falta y cuánto hacer por día + tests
src/lib/screen-time.ts Tiempo de pantalla: límites, promedios y comparaciones + tests
src/lib/calendar.ts    Lectura del calendario y cruce con hábitos + tests
src/lib/reminder.ts    Qué te falta de hoy para el recordatorio + tests
src/lib/offline/       Cola sin conexión (IndexedDB), sincronización y conflictos + tests
public/sw.js           Service worker: notificaciones y copia para usar sin señal
src/app/api/cron/      Cron jobs de Vercel (calendario 04:00, recordatorio 21:00)
src/lib/supabase/      Clientes de Supabase y tipos de la base
```

### Decisiones importantes

- **Fechas**: el "hoy" se calcula con la zona horaria de tu perfil (Ajustes → Zona horaria). Las fechas se guardan como `date`, sin hora, así nunca se corren por UTC.
- **Respuesta instantánea y sin conexión**: al tildar, la pantalla cambia en el momento y el cambio va a una cola guardada en el dispositivo (IndexedDB). Con señal se manda enseguida; sin señal, cuando vuelva. Varios cambios sobre lo mismo se juntan y llega el último. Si el servidor rechaza uno para siempre (por ejemplo, borraste ese hábito), te avisa cuál.
- **Conflictos**: gana el cambio más reciente según cuándo lo hiciste, no cuándo llegó. Si tildaste algo sin señal en el celular a las 9 y lo destildaste en la compu a las 10, queda destildado aunque el celular se conecte después. La hora del dispositivo nunca puede ser posterior a la del servidor.
- **Meta por sesión**: un hábito sí/no semanal o mensual puede pedir minutos por vez (Estudio personal: 40 min, mínimo 20). Llegar a la meta cuenta como hecho, llegar al mínimo como versión mínima, y menos queda anotado pero no suma.
- **Rachas**: los días en pausa (Ajustes → Pausas), los días que no tocan y el día de hoy sin terminar no cortan una racha. Las metas semanales cuentan semanas seguidas cumplidas. Los hábitos a evitar cuentan días limpio.
- **Mes contra mes**: los dos meses se comparan hasta el mismo día (si el mes pasado es más corto, hasta su último día).
- **Tiempo de pantalla**: se carga en Hoy (por defecto el día de ayer, que ya está cerrado). Si alguna plataforma pasa su límite, el hábito «Pantallas bajo control» cuenta como falla ese día; si está todo dentro del límite, como día limpio. Los días sin datos no cortan la racha. Los límites se cambian en Ajustes → Plataformas.
- **Recaídas**: al marcar que pasó un hábito a evitar, se abre una nota opcional (disparador, qué sentías, intensidad, plan). Dashboard → Mis puntos flacos muestra los patrones.
- **Proyectos**: el ritmo necesario es lo que falta dividido por los días que quedan, contando hoy. Un proyecto está «atrasado» si llevás menos de lo que hubieras hecho yendo parejo desde el inicio. Al llegar al total se marca cumplido solo. Los que vencen en 7 días o están atrasados aparecen arriba en Hoy.
- **XP y niveles**: 10 XP por hábito cumplido (5 si hiciste la versión mínima), ×1,5 con racha de 7 o más, ×2 con 30 o más, y +100 por cada semana cerrada al 100 %.
- **Logros**: se calculan de tus datos y se guardan al desbloquearse (quedan aunque después borres un registro). Al tildar algo, la app chequea a los segundos y festeja lo nuevo. Están en Dashboard → Logros. Los que dependen de un hábito que borraste no aparecen.
- **Insights**: frases calculadas con tus últimas 8 semanas (sin contar hoy). Solo aparecen si hay al menos 4 días para comparar en cada grupo y la diferencia es clara.
- **Calendario**: los planificados se guardan aparte (`calendar_plans`), nunca como registros. Un hábito planificado cuenta como obligatorio ese día, igual en Hoy que en el dashboard. Solo los cron jobs usan la secret key de Supabase; todo lo demás pasa por tu sesión y RLS.
- **Seguridad**: todas las tablas tienen RLS con `user_id = auth.uid()`. Los usuarios anónimos no tienen ningún permiso.
