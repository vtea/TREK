import {
  Body,
  Controller,
  Get,
  HttpException,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import type { User } from '../../types';
import { JwtAuthGuard } from '../auth/jwt-auth.guard';
import { CurrentUser } from '../auth/current-user.decorator';
import { RateLimitService } from '../auth/rate-limit.service';
import { aiPlanningMcpConfigSchema } from '@trek/shared';
import {
  getAiPlanningMcpConfig,
  saveUserAiPlanningMcpConfig,
  validateMcpConfigForUser,
} from '../../services/aiPlanningMcpService';
import { listExternalTools } from '../../services/mcpExternalClient';
import { listInternalToolNames } from '../../services/mcpInternalToolRegistry';

const RL_WINDOW = 60 * 1000;
const RL_TEST_MAX = 10;

@Controller('api/settings/ai-planning-mcp')
@UseGuards(JwtAuthGuard)
export class AiPlanningMcpController {
  constructor(private readonly rl: RateLimitService) {}

  @Get()
  get(@CurrentUser() user: User) {
    return getAiPlanningMcpConfig(user.id);
  }

  @Put()
  put(@CurrentUser() user: User, @Body() body: unknown) {
    const parsed = aiPlanningMcpConfigSchema.safeParse(body);
    if (!parsed.success) throw new HttpException({ error: 'common.invalidRequest' }, 400);
    try {
      validateMcpConfigForUser(user.id, parsed.data);
      return saveUserAiPlanningMcpConfig(user.id, parsed.data);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'common.error';
      throw new HttpException({ error: msg }, 400);
    }
  }

  @Post('test')
  async test(@CurrentUser() user: User, @Body() body: { serverId?: string }) {
    const bucket = `ai_planning_mcp_test_${user.id}`;
    if (!this.rl.check(bucket, String(user.id), RL_TEST_MAX, RL_WINDOW, Date.now())) {
      throw new HttpException({ error: 'common.tooManyRequestsLater' }, 429);
    }
    const config = getAiPlanningMcpConfig(user.id);
    const server = config.servers.find(s => s.id === body.serverId);
    if (!server) throw new HttpException({ error: 'travelPlan.mcp.serverNotFound' }, 404);

    try {
      if (server.type === 'internal') {
        return { ok: true, tools: server.tools.length ? server.tools : listInternalToolNames() };
      }
      const tools = await listExternalTools(user.id, server.id, server);
      return { ok: true, tools: tools.map(t => t.name) };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'travelPlan.mcp.testFailed';
      throw new HttpException({ error: msg, ok: false }, 502);
    }
  }
}
