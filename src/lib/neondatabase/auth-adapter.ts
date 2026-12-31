import type {
  Adapter,
  AdapterAccount,
  AdapterSession,
  AdapterUser,
  VerificationToken,
} from "next-auth/adapters";
import { sql } from "@/lib/neondatabase/admin";

function mapUser(row: Record<string, unknown>): AdapterUser {
  return {
    id: String(row.id),
    name: row.name ? String(row.name) : null,
    email: String(row.email),
    emailVerified: row.email_verified ? new Date(String(row.email_verified)) : null,
    image: row.image ? String(row.image) : null,
  };
}

function mapSession(row: Record<string, unknown>): AdapterSession {
  return {
    sessionToken: String(row.session_token),
    userId: String(row.user_id),
    expires: new Date(String(row.expires)),
  };
}

export function NeonAuthAdapter(): Adapter {
  return {
    async createUser(user) {
      const id = user.id || crypto.randomUUID();
      const rows = await sql`
        INSERT INTO users (id, name, email, email_verified, image)
        VALUES (
          ${id},
          ${user.name ?? null},
          ${user.email},
          ${user.emailVerified ? user.emailVerified.toISOString() : null},
          ${user.image ?? null}
        )
        RETURNING id, name, email, email_verified, image
      `;
      return mapUser(rows[0]);
    },

    async getUser(id) {
      const rows = await sql`
        SELECT id, name, email, email_verified, image
        FROM users
        WHERE id = ${id}
        LIMIT 1
      `;
      return rows.length > 0 ? mapUser(rows[0]) : null;
    },

    async getUserByEmail(email) {
      const rows = await sql`
        SELECT id, name, email, email_verified, image
        FROM users
        WHERE LOWER(email) = LOWER(${email})
        LIMIT 1
      `;
      return rows.length > 0 ? mapUser(rows[0]) : null;
    },

    async getUserByAccount({ provider, providerAccountId }) {
      const rows = await sql`
        SELECT u.id, u.name, u.email, u.email_verified, u.image
        FROM users u
        INNER JOIN accounts a ON a.user_id = u.id
        WHERE a.provider = ${provider}
          AND a.provider_account_id = ${providerAccountId}
        LIMIT 1
      `;
      return rows.length > 0 ? mapUser(rows[0]) : null;
    },

    async updateUser(user) {
      const existing = await this.getUser?.(user.id);
      if (!existing) {
        throw new Error(`User ${user.id} not found`);
      }
      const rows = await sql`
        UPDATE users
        SET
          name = ${user.name !== undefined ? user.name : existing.name},
          email = ${user.email !== undefined ? user.email : existing.email},
          email_verified = ${
            user.emailVerified !== undefined
              ? user.emailVerified
                ? user.emailVerified.toISOString()
                : null
              : existing.emailVerified
                ? existing.emailVerified.toISOString()
                : null
          },
          image = ${user.image !== undefined ? user.image : existing.image}
        WHERE id = ${user.id}
        RETURNING id, name, email, email_verified, image
      `;
      return mapUser(rows[0]);
    },

    async deleteUser(userId) {
      await sql`DELETE FROM users WHERE id = ${userId}`;
    },

    async linkAccount(account: AdapterAccount) {
      await sql`
        INSERT INTO accounts (
          user_id,
          type,
          provider,
          provider_account_id,
          refresh_token,
          access_token,
          expires_at,
          token_type,
          scope,
          id_token,
          session_state
        )
        VALUES (
          ${account.userId},
          ${account.type},
          ${account.provider},
          ${account.providerAccountId},
          ${account.refresh_token ?? null},
          ${account.access_token ?? null},
          ${account.expires_at ?? null},
          ${account.token_type ?? null},
          ${account.scope ?? null},
          ${account.id_token ?? null},
          ${account.session_state ? String(account.session_state) : null}
        )
        ON CONFLICT (provider, provider_account_id) DO NOTHING
      `;
      return account;
    },

    async unlinkAccount({ provider, providerAccountId }) {
      await sql`
        DELETE FROM accounts
        WHERE provider = ${provider}
          AND provider_account_id = ${providerAccountId}
      `;
    },

    async createSession(session) {
      const rows = await sql`
        INSERT INTO sessions (session_token, user_id, expires)
        VALUES (${session.sessionToken}, ${session.userId}, ${session.expires.toISOString()})
        RETURNING session_token, user_id, expires
      `;
      return mapSession(rows[0]);
    },

    async getSessionAndUser(sessionToken) {
      const rows = await sql`
        SELECT
          s.session_token,
          s.user_id,
          s.expires,
          u.id AS u_id,
          u.name AS u_name,
          u.email AS u_email,
          u.email_verified AS u_email_verified,
          u.image AS u_image
        FROM sessions s
        INNER JOIN users u ON u.id = s.user_id
        WHERE s.session_token = ${sessionToken}
        LIMIT 1
      `;
      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        session: mapSession(row),
        user: {
          id: String(row.u_id),
          name: row.u_name ? String(row.u_name) : null,
          email: String(row.u_email),
          emailVerified: row.u_email_verified ? new Date(String(row.u_email_verified)) : null,
          image: row.u_image ? String(row.u_image) : null,
        },
      };
    },

    async updateSession(session) {
      if (!session.expires) return null;
      const rows = await sql`
        UPDATE sessions
        SET expires = ${session.expires.toISOString()}
        WHERE session_token = ${session.sessionToken}
        RETURNING session_token, user_id, expires
      `;
      return rows.length > 0 ? mapSession(rows[0]) : null;
    },

    async deleteSession(sessionToken) {
      await sql`DELETE FROM sessions WHERE session_token = ${sessionToken}`;
    },

    async createVerificationToken(verificationToken: VerificationToken) {
      const rows = await sql`
        INSERT INTO verification_tokens (identifier, token, expires)
        VALUES (
          ${verificationToken.identifier},
          ${verificationToken.token},
          ${verificationToken.expires.toISOString()}
        )
        RETURNING identifier, token, expires
      `;
      const row = rows[0];
      return {
        identifier: String(row.identifier),
        token: String(row.token),
        expires: new Date(String(row.expires)),
      };
    },

    async useVerificationToken({ identifier, token }) {
      const rows = await sql`
        DELETE FROM verification_tokens
        WHERE identifier = ${identifier} AND token = ${token}
        RETURNING identifier, token, expires
      `;
      if (rows.length === 0) return null;
      const row = rows[0];
      return {
        identifier: String(row.identifier),
        token: String(row.token),
        expires: new Date(String(row.expires)),
      };
    },
  };
}
