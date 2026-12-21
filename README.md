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
3. Antes de tocar *Deploy*, abrí **Environment Variables** y cargá las mismas dos variables de tu `.env.local`.
4. Tocá **Deploy**.
5. Las funciones del servidor corren en `iad1` (Washington), al lado de tu base en us-east-1. Ya está configurado en `vercel.json`, no tenés que tocar nada.
6. En Supabase → **Authentication → URL Configuration**, poné en **Site URL** la dirección que te dio Vercel (por ejemplo `https://habitos-tuusuario.vercel.app`).

Cada vez que subas cambios a GitHub, Vercel vuelve a publicar solo.

---

## 5. Cómo está organizado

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
src/lib/supabase/      Clientes de Supabase y tipos de la base
```

### Decisiones importantes

- **Fechas**: el "hoy" se calcula con la zona horaria de tu perfil (Ajustes → Zona horaria). Las fechas se guardan como `date`, sin hora, así nunca se corren por UTC.
- **Respuesta instantánea**: al tildar un hábito, la pantalla cambia en el momento y el guardado va en segundo plano. Si falla, vuelve atrás y te avisa.
- **Rachas**: los días en pausa (Ajustes → Pausas), los días que no tocan y el día de hoy sin terminar no cortan una racha. Las metas semanales cuentan semanas seguidas cumplidas. Los hábitos a evitar cuentan días limpio.
- **Mes contra mes**: los dos meses se comparan hasta el mismo día (si el mes pasado es más corto, hasta su último día).
- **Tiempo de pantalla**: se carga en Hoy (por defecto el día de ayer, que ya está cerrado). Si alguna plataforma pasa su límite, el hábito «Pantallas bajo control» cuenta como falla ese día; si está todo dentro del límite, como día limpio. Los días sin datos no cortan la racha. Los límites se cambian en Ajustes → Plataformas.
- **Recaídas**: al marcar que pasó un hábito a evitar, se abre una nota opcional (disparador, qué sentías, intensidad, plan). Dashboard → Mis puntos flacos muestra los patrones.
- **Proyectos**: el ritmo necesario es lo que falta dividido por los días que quedan, contando hoy. Un proyecto está «atrasado» si llevás menos de lo que hubieras hecho yendo parejo desde el inicio. Al llegar al total se marca cumplido solo. Los que vencen en 7 días o están atrasados aparecen arriba en Hoy.
- **XP y niveles**: 10 XP por hábito cumplido (5 si hiciste la versión mínima), ×1,5 con racha de 7 o más, ×2 con 30 o más, y +100 por cada semana cerrada al 100 %.
- **Logros**: se calculan de tus datos y se guardan al desbloquearse (quedan aunque después borres un registro). Al tildar algo, la app chequea a los segundos y festeja lo nuevo. Están en Dashboard → Logros. Los que dependen de un hábito que borraste no aparecen.
- **Insights**: frases calculadas con tus últimas 8 semanas (sin contar hoy). Solo aparecen si hay al menos 4 días para comparar en cada grupo y la diferencia es clara.
- **Seguridad**: todas las tablas tienen RLS con `user_id = auth.uid()`. Los usuarios anónimos no tienen ningún permiso.
