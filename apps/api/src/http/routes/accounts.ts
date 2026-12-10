// Author(s): Isabel Sullivan
// Start date: 2026-11-16
// Last updated: 2026-11-16
// P5: MVP
// Purpose: HTTP routes for invites, account setup, and password resets

import rateLimit from "@fastify/rate-limit";
import type { FastifyInstance } from "fastify";
import type { AccountService, CompletePasswordResetRequest, InviteRequest } from "../../services/AccountService.js";

//What the setup page sends
interface SetupBody {
    token: string;
    name: string;
    username?: string | null;
    phone?: string | null;
    password: string;
}

interface PasswordResetRequestBody {
    email: string;
}

const inviteSchema = {
    body: {
        type: "object",
        required: ["email", "role", "language"],
        properties: {
            email: {type: "string", format: "email", maxLength: 255},
            role: {type: "string", enum: ["admin", "provider", "board", "trainee"]},
            language: {type: "string", enum: ["en", "es"]},
            },
        },
} as const;

const passwordResetRequestSchema = {
    body: {
        type: "object",
        required: ["email"],
        properties: {
            email: {type: "string", format: "email", maxLength: 255},
        },
    },
} as const;

const passwordResetSchema = {
    body: {
        type: "object",
        required: ["token", "password"],
        properties: {
            token: {type: "string", minLength: 1, maxLength: 200},
            password: {type: "string", maxLength: 200},
        },
    },
} as const;

const setupSchema = {
    body: {
        type: "object",
        required: ["token", "name", "password"],
        properties: {
            token: {type: "string", minLength: 1, maxLength: 200},            
            name: {type: "string", minLength: 1, maxLength: 100},
            username: {type: ["string", "null"], maxLength: 50},
            phone: {type: ["string", "null"], maxLength: 50},
            password: {type: "string", maxLength: 200},
        },
    },
} as const;

export function registerAccountRoutes(app: FastifyInstance, accounts: AccountService){
    app.register(async (scope) => {
        await scope.register(rateLimit, {global: false});

        scope.post<{Body: PasswordResetRequestBody}>(
            "/auth/password-reset/request",
            {
                config: {public: true, rateLimit: {max: 5, timeWindow: "1 hour"}},
                schema: passwordResetRequestSchema,
            },
            async (request, reply) => {
                reply.header("cache-control", "no-store");
                try {
                    await accounts.requestPasswordReset(request.body.email);
                } catch (error) {
                    request.log.error({err: error}, "Failed to send password reset email");
                }
                return reply.code(202).send({
                    message: "If an account exists for that email, a password reset link will be sent.",
                });
            }
        );

        scope.post<{Body: CompletePasswordResetRequest}>(
            "/auth/password-reset/complete",
            {
                config: {public: true, rateLimit: {max: 10, timeWindow: "1 minute"}},
                schema: passwordResetSchema,
            },
            async (request, reply) => {
                const result = await accounts.completePasswordReset(request.body);
                if (!result.ok) {
                    return reply.code(400).send({error: result.error});
                }
                return reply.code(204).send();
            }
        );
    });

    //Admin invites someone by email
    app.post<{Body: InviteRequest}>("/users/invite", 
        {config: {permission: "user.invite"}, schema: inviteSchema},
        async (request, reply) => {
            const result = await accounts.invite(request.currentUser?.user_id ?? null, request.body);
            if(!result.ok) {
                return reply.code(409).send({error: result.error});
            }
            return reply
                .code(result.resent ? 200 : 201) 
                .send({user_id: result.userId, resent: result.resent});
        }
    );

    app.post<{Body: SetupBody }>("/auth/setup",
        {config: {public: true}, schema: setupSchema},
        async (request, reply) => {
            const result = await accounts.completeSetup({token: request.body.token, name: request.body.name, username: request.body.username ?? null, phone: request.body.phone ?? null, password: request.body.password, });   
        if(!result.ok){
            return reply.code(400).send({error: result.error});
        }
        return reply.code(204).send();
    }); 
}
