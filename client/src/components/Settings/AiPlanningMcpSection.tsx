import { useEffect, useState } from 'react'
import { Plus, RefreshCw, Trash2, Sparkles } from 'lucide-react'
import Section from './Section'
import ToggleSwitch from './ToggleSwitch'
import CustomSelect from '../shared/CustomSelect'
import Modal from '../shared/Modal'
import { useTranslation } from '../../i18n'
import { useToast } from '../shared/Toast'
import { aiPlanningMcpApi } from '../../api/client'
import { getTranslatedApiErrorMessage } from '../../utils/apiError'
import { useAuthStore } from '../../store/authStore'
import {
  DEFAULT_AI_PLANNING_MCP_CONFIG,
  DEFAULT_INTERNAL_MCP_SERVER,
  type AiPlanningMcpConfig,
  type AiPlanningMcpServer,
} from '@trek/shared'

export default function AiPlanningMcpSection() {
  const { t } = useTranslation()
  const toast = useToast()
  const isAdmin = useAuthStore(s => s.user?.role === 'admin')
  const [config, setConfig] = useState<AiPlanningMcpConfig>(DEFAULT_AI_PLANNING_MCP_CONFIG)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [addOpen, setAddOpen] = useState(false)
  const [addType, setAddType] = useState<'remote' | 'stdio'>('remote')
  const [addLabel, setAddLabel] = useState('')
  const [addUrl, setAddUrl] = useState('')
  const [addCommand, setAddCommand] = useState('npx')
  const [addArgs, setAddArgs] = useState('-y @modelcontextprotocol/server-brave-search')
  const [testingId, setTestingId] = useState<string | null>(null)

  useEffect(() => {
    aiPlanningMcpApi.get()
      .then(c => setConfig(c.servers?.length ? c : DEFAULT_AI_PLANNING_MCP_CONFIG))
      .catch(() => setConfig(DEFAULT_AI_PLANNING_MCP_CONFIG))
      .finally(() => setLoading(false))
  }, [])

  const updateServer = (id: string, patch: Partial<AiPlanningMcpServer>) => {
    setConfig(prev => ({
      servers: prev.servers.map(s => s.id === id ? { ...s, ...patch } as AiPlanningMcpServer : s),
    }))
  }

  const removeServer = (id: string) => {
    if (id === 'trek') return
    setConfig(prev => ({ servers: prev.servers.filter(s => s.id !== id) }))
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      const saved = await aiPlanningMcpApi.save(config)
      setConfig(saved)
      toast.success(t('travelPlan.mcp.saved'))
      return saved
    } catch (err) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'common.error'))
      return null
    } finally {
      setSaving(false)
    }
  }

  const handleTest = async (serverId: string) => {
    setTestingId(serverId)
    try {
      const saved = await handleSave()
      if (!saved) return
      const r = await aiPlanningMcpApi.test(serverId)
      toast.success(t('travelPlan.mcp.testOk', { count: r.tools?.length ?? 0 }))
    } catch (err) {
      toast.error(getTranslatedApiErrorMessage(t, err, 'travelPlan.mcp.testFailed'))
    } finally {
      setTestingId(null)
    }
  }

  const handleAdd = () => {
    const id = `ext-${Date.now()}`
    const label = addLabel.trim() || id
    let server: AiPlanningMcpServer
    if (addType === 'remote') {
      server = { id, label, enabled: true, type: 'remote', url: addUrl.trim() }
    } else {
      server = {
        id,
        label,
        enabled: true,
        type: 'stdio',
        command: addCommand.trim() || 'npx',
        args: addArgs.split(/\s+/).filter(Boolean),
      }
    }
    setConfig(prev => ({ servers: [...prev.servers, server] }))
    setAddOpen(false)
    setAddLabel('')
    setAddUrl('')
  }

  if (loading) return null

  const hasInternal = config.servers.some(s => s.id === 'trek')
  const servers = hasInternal ? config.servers : [DEFAULT_INTERNAL_MCP_SERVER, ...config.servers]

  const addTypeOptions = isAdmin
    ? [
        { value: 'remote', label: t('travelPlan.mcp.type.remote') },
        { value: 'stdio', label: t('travelPlan.mcp.type.stdio') },
      ]
    : [{ value: 'remote', label: t('travelPlan.mcp.type.remote') }]

  return (
    <Section title={t('travelPlan.mcp.title')} icon={Sparkles}>
      <p className="text-xs text-content-muted -mt-2 mb-2">{t('travelPlan.mcp.subtitle')}</p>
      <p className="text-xs text-content-muted mb-4">{t('travelPlan.mcp.domesticHint')}</p>
      {isAdmin && (
        <p className="text-xs text-content-muted mb-4">{t('travelPlan.mcp.braveEnvHint')}</p>
      )}
      <div className="space-y-3">
        {servers.map(s => (
          <div key={s.id} className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-edge">
            <div className="flex-1 min-w-[140px]">
              <div className="font-medium text-sm text-content">{s.label}</div>
              <div className="text-xs text-content-muted">
                {s.type === 'internal' && t('travelPlan.mcp.type.internal')}
                {s.type === 'remote' && t('travelPlan.mcp.type.remote')}
                {s.type === 'stdio' && t('travelPlan.mcp.type.stdio')}
              </div>
            </div>
            <ToggleSwitch
              on={s.enabled}
              onToggle={() => updateServer(s.id, { enabled: !s.enabled })}
            />
            <button
              type="button"
              onClick={() => handleTest(s.id)}
              disabled={testingId === s.id || saving}
              className="text-xs px-2 py-1 rounded border border-edge flex items-center gap-1"
            >
              <RefreshCw size={12} className={testingId === s.id ? 'animate-spin' : ''} />
              {t('travelPlan.mcp.test')}
            </button>
            {s.id !== 'trek' && (
              <button type="button" onClick={() => removeServer(s.id)} className="text-content-muted p-1">
                <Trash2 size={14} />
              </button>
            )}
          </div>
        ))}
      </div>
      <div className="flex flex-wrap gap-2 mt-4">
        {isAdmin && (
          <button
            type="button"
            onClick={() => {
              const id = 'brave-search'
              if (config.servers.some(s => s.id === id)) return
              setConfig(prev => ({
                servers: [...prev.servers, {
                  id,
                  label: t('travelPlan.mcp.braveSearchLabel'),
                  enabled: true,
                  type: 'stdio' as const,
                  command: 'npx',
                  args: ['-y', '@modelcontextprotocol/server-brave-search'],
                }],
              }))
              toast.success(t('travelPlan.mcp.braveAdded'))
            }}
            className="text-sm px-3 py-1.5 rounded-lg border border-edge flex items-center gap-1"
          >
            <Sparkles size={14} />
            {t('travelPlan.mcp.addBrave')}
          </button>
        )}
        <button
          type="button"
          onClick={() => {
            setAddType('remote')
            setAddOpen(true)
          }}
          className="text-sm px-3 py-1.5 rounded-lg border border-edge flex items-center gap-1"
        >
          <Plus size={14} />
          {t('travelPlan.mcp.add')}
        </button>
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="text-sm px-3 py-1.5 rounded-lg bg-slate-900 text-white disabled:opacity-50"
        >
          {saving ? t('common.saving') : t('travelPlan.mcp.save')}
        </button>
      </div>

      <Modal
        isOpen={addOpen}
        onClose={() => setAddOpen(false)}
        title={t('travelPlan.mcp.add')}
        size="md"
        footer={
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setAddOpen(false)} className="px-3 py-1.5 text-sm border rounded-lg">
              {t('common.cancel')}
            </button>
            <button type="button" onClick={handleAdd} className="px-3 py-1.5 text-sm bg-slate-900 text-white rounded-lg">
              {t('common.add')}
            </button>
          </div>
        }
      >
        <div className="space-y-3">
          <CustomSelect
            value={addType}
            onChange={v => setAddType(v as 'remote' | 'stdio')}
            options={addTypeOptions}
          />
          <input
            className="w-full border border-edge rounded-lg px-3 py-2 text-sm"
            placeholder="Label"
            value={addLabel}
            onChange={e => setAddLabel(e.target.value)}
          />
          {addType === 'remote' ? (
            <input
              className="w-full border border-edge rounded-lg px-3 py-2 text-sm"
              placeholder="https://..."
              value={addUrl}
              onChange={e => setAddUrl(e.target.value)}
            />
          ) : (
            <>
              <input
                className="w-full border border-edge rounded-lg px-3 py-2 text-sm"
                value={addCommand}
                onChange={e => setAddCommand(e.target.value)}
              />
              <input
                className="w-full border border-edge rounded-lg px-3 py-2 text-sm"
                placeholder="args"
                value={addArgs}
                onChange={e => setAddArgs(e.target.value)}
              />
            </>
          )}
        </div>
      </Modal>
    </Section>
  )
}
