'use server';

import pool from '@/lib/db';
import { revalidatePath } from 'next/cache';
import bcrypt from 'bcryptjs';
import { getCurrentUserAuth } from '@/actions/auth';
import { getDefaultPermissionsForRole, resolvePermissions, UserPermissions, UserRole } from '@/lib/permisos';

const VALID_ROLES: UserRole[] = ['ADMIN', 'SUPERVISOR', 'VENDEDOR', 'EMPLEADO'];

export async function getUsuarios() {
  try {
    const [rows] = await pool.query(`
      SELECT u.id, u.nombre, u.email, u.rol, u.permisos, u.cliente_id,
             c.razon_social as cliente_nombre,
             p.id as personal_id, p.nombre as personal_nombre
      FROM usuarios u
      LEFT JOIN clientes c ON u.cliente_id = c.id
      LEFT JOIN personal p ON p.usuario_id = u.id AND p.eliminado = 0
      WHERE u.eliminado = 0
      ORDER BY u.id DESC
    `);
    const data = (rows as any[]).map((u) => ({
      ...u,
      permisos: resolvePermissions(String(u.rol || 'EMPLEADO'), u.permisos),
    }));
    return { success: true, data };
  } catch (error: any) {
    console.error('Error fetching usuarios:', error);
    return { success: false, error: error.message };
  }
}

export async function createUsuario(data: any) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth?.isAdmin) {
      return { success: false, error: 'Solo los administradores pueden crear usuarios.' };
    }

    const { nombre, email, password, rol, permisos } = data;
    const finalRol: UserRole = VALID_ROLES.includes(rol) ? rol : 'EMPLEADO';
    const finalPermisos = finalRol === 'ADMIN'
      ? getDefaultPermissionsForRole('ADMIN')
      : resolvePermissions(finalRol, permisos);

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      `INSERT INTO usuarios (nombre, email, password_hash, rol, permisos, cliente_id) 
       VALUES (?, ?, ?, ?, ?, NULL)`,
      [nombre, email, passwordHash, finalRol, JSON.stringify(finalPermisos)]
    );
    revalidatePath('/dashboard/usuarios');
    return { success: true, insertId: (result as any).insertId };
  } catch (error: any) {
    console.error('Error creating usuario:', error);
    return { success: false, error: error.message };
  }
}

export async function updateUsuario(id: number, data: any) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth?.isAdmin) {
      return { success: false, error: 'Solo los administradores pueden editar usuarios.' };
    }

    const { nombre, email, password, rol } = data;
    const finalRol: UserRole = VALID_ROLES.includes(rol) ? rol : 'EMPLEADO';

    const [existingRows] = await pool.query('SELECT rol, permisos FROM usuarios WHERE id = ? LIMIT 1', [id]);
    const existing = (existingRows as any[])[0];
    const roleChanged = existing && existing.rol !== finalRol;
    const nextPermisos = roleChanged
      ? getDefaultPermissionsForRole(finalRol)
      : resolvePermissions(finalRol, existing?.permisos);

    if (password && password.trim() !== '') {
      const salt = await bcrypt.genSalt(10);
      const passwordHash = await bcrypt.hash(password, salt);
      await pool.query(
        `UPDATE usuarios 
         SET nombre = ?, email = ?, password_hash = ?, rol = ?, permisos = ?, cliente_id = NULL
         WHERE id = ?`,
        [nombre, email, passwordHash, finalRol, JSON.stringify(nextPermisos), id]
      );
    } else {
      await pool.query(
        `UPDATE usuarios 
         SET nombre = ?, email = ?, rol = ?, permisos = ?, cliente_id = NULL
         WHERE id = ?`,
        [nombre, email, finalRol, JSON.stringify(nextPermisos), id]
      );
    }
    
    revalidatePath('/dashboard/usuarios');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function updateUsuarioPermisos(id: number, permisos: UserPermissions) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth?.isAdmin) {
      return { success: false, error: 'Solo los administradores pueden modificar permisos.' };
    }

    const [rows] = await pool.query('SELECT rol FROM usuarios WHERE id = ? LIMIT 1', [id]);
    const usuario = (rows as any[])[0];
    if (!usuario) return { success: false, error: 'Usuario no encontrado' };
    if (usuario.rol === 'ADMIN') {
      return { success: false, error: 'Los administradores siempre tienen acceso total.' };
    }

    const sanitized = resolvePermissions(String(usuario.rol), permisos);
    await pool.query('UPDATE usuarios SET permisos = ? WHERE id = ?', [JSON.stringify(sanitized), id]);
    revalidatePath('/dashboard/usuarios');
    return { success: true, permisos: sanitized };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function deleteUsuario(id: number) {
  try {
    const auth = await getCurrentUserAuth();
    if (!auth?.isAdmin) {
      return { success: false, error: 'Solo los administradores pueden eliminar usuarios.' };
    }
    if (auth.id === id) {
      return { success: false, error: 'No puedes eliminar tu propio usuario.' };
    }

    await pool.query('UPDATE usuarios SET eliminado = 1 WHERE id = ?', [id]);
    revalidatePath('/dashboard/usuarios');
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

export async function changePasswordAction(userId: number, currentPassword: string, newPassword: string) {
  try {
    const [rows] = await pool.query('SELECT password_hash FROM usuarios WHERE id = ?', [userId]);
    const usuarios = rows as any[];
    if (usuarios.length === 0) return { success: false, error: 'Usuario no encontrado' };

    const isValid = await bcrypt.compare(currentPassword, usuarios[0].password_hash);
    if (!isValid) return { success: false, error: 'Contraseña actual incorrecta' };

    const salt = await bcrypt.genSalt(10);
    const newHash = await bcrypt.hash(newPassword, salt);

    await pool.query('UPDATE usuarios SET password_hash = ? WHERE id = ?', [newHash, userId]);
    return { success: true };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
}

