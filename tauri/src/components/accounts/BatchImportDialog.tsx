import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Account } from '@/services/config'
import { useTranslation } from 'react-i18next'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

interface Props {
  open: boolean
  onClose: () => void
  onImport: (accounts: Account[]) => Promise<void>
  existingAccounts: Account[]
}

type AccountType = 'claude-api' | 'claude-oauth' | 'gemini' | 'openai-responses'

interface ValidationResult {
  valid: string[]
  duplicates: string[]
  invalid: string[]
}

export function BatchImportDialog({ open, onClose, onImport, existingAccounts }: Props) {
  const { t } = useTranslation()
  const [accountType, setAccountType] = useState<AccountType>('claude-api')
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [validationResult, setValidationResult] = useState<ValidationResult | null>(null)

  // 高级选项
  const [showAdvanced, setShowAdvanced] = useState(false)
  const [customApiUrl, setCustomApiUrl] = useState('')
  const [useProxy, setUseProxy] = useState(false)
  const [proxyType, setProxyType] = useState<'socks5' | 'http'>('socks5')
  const [proxyHost, setProxyHost] = useState('')
  const [proxyPort, setProxyPort] = useState<number>(1080)
  const [proxyUsername, setProxyUsername] = useState('')
  const [proxyPassword, setProxyPassword] = useState('')

  // 生成唯一的账户 ID
  const generateAccountId = (type: string, index: number): string => {
    const baseId = `${type}-${index}`
    let id = baseId
    let counter = 1

    // 确保 ID 唯一
    while (existingAccounts.some(acc => acc.id === id)) {
      id = `${baseId}-${counter}`
      counter++
    }

    return id
  }

  // 生成账户名称
  const generateAccountName = (type: string, index: number): string => {
    const typeNames: Record<string, string> = {
      'claude-api': 'Claude API',
      'claude-oauth': 'Claude OAuth',
      'gemini': 'Gemini',
      'openai-responses': 'OpenAI Responses',
    }
    return `${typeNames[type]} ${index}`
  }

  // 获取账户的凭证值（用于检测重复）
  const getCredential = (account: Account): string | null => {
    switch (account.type) {
      case 'claude-api':
      case 'openai-responses':
        return account.api_key ?? null
      case 'claude-oauth':
      case 'gemini':
        return account.refresh_token ?? null
      default:
        return null
    }
  }

  // 验证输入的凭证
  const validateCredentials = (credentials: string[]): ValidationResult => {
    const existingCredentials = new Set(
      existingAccounts
        .map(getCredential)
        .filter((c): c is string => c !== null)
    )

    const valid: string[] = []
    const duplicates: string[] = []
    const invalid: string[] = []
    const seenInInput = new Set<string>()

    credentials.forEach(credential => {
      // 检查是否为空
      if (!credential || credential.trim().length === 0) {
        invalid.push(credential)
        return
      }

      const trimmed = credential.trim()

      // 检查是否在当前输入中重复
      if (seenInInput.has(trimmed)) {
        duplicates.push(trimmed)
        return
      }

      seenInInput.add(trimmed)

      // 检查是否与现有账户重复
      if (existingCredentials.has(trimmed)) {
        duplicates.push(trimmed)
        return
      }

      valid.push(trimmed)
    })

    return { valid, duplicates, invalid }
  }

  const handleValidate = () => {
    const lines = input.split('\n').map(line => line.trim())
    const result = validateCredentials(lines)
    setValidationResult(result)
  }

  const handleImport = async () => {
    const lines = input.split('\n').map(line => line.trim()).filter(line => line.length > 0)

    if (lines.length === 0) {
      alert(t('batchImport.noInput'))
      return
    }

    // 验证凭证
    const result = validateCredentials(lines)

    if (result.valid.length === 0) {
      alert(t('batchImport.noValidCredentials'))
      return
    }

    // 如果有重复或无效的凭证，询问用户
    if (result.duplicates.length > 0 || result.invalid.length > 0) {
      const messages = []
      if (result.duplicates.length > 0) {
        messages.push(t('batchImport.duplicatesFound', { count: result.duplicates.length }))
      }
      if (result.invalid.length > 0) {
        messages.push(t('batchImport.invalidFound', { count: result.invalid.length }))
      }
      messages.push(t('batchImport.confirmImportValid', { count: result.valid.length }))

      if (!confirm(messages.join('\n\n'))) {
        return
      }
    }

    setLoading(true)
    try {
      // 构建代理配置
      const proxyConfig = useProxy && proxyHost ? {
        type: proxyType,
        host: proxyHost,
        port: proxyPort,
        username: proxyUsername || undefined,
        password: proxyPassword || undefined,
      } : undefined

      // 只导入有效的凭证
      const newAccounts: Account[] = result.valid.map((credential, index) => {
        const accountIndex = existingAccounts.length + index + 1
        const id = generateAccountId(accountType, accountIndex)
        const name = generateAccountName(accountType, accountIndex)
        const priority = 100 - index // 优先级递减

        // 基础配置
        const baseConfig = {
          id,
          name,
          priority,
          enabled: true,
          api_url: customApiUrl || undefined,
          proxy: proxyConfig,
        }

        switch (accountType) {
          case 'claude-api':
            return {
              type: 'claude-api',
              ...baseConfig,
              api_key: credential,
            }

          case 'claude-oauth':
            return {
              type: 'claude-oauth',
              ...baseConfig,
              refresh_token: credential,
            }

          case 'gemini':
            return {
              type: 'gemini',
              ...baseConfig,
              refresh_token: credential,
            }

          case 'openai-responses':
            return {
              type: 'openai-responses',
              ...baseConfig,
              api_key: credential,
            }

          default:
            throw new Error(`Unknown account type: ${accountType}`)
        }
      })

      await onImport(newAccounts)

      // 显示成功消息
      alert(t('batchImport.importSuccess', {
        imported: result.valid.length,
        skipped: result.duplicates.length + result.invalid.length
      }))

      setInput('')
      setValidationResult(null)
      onClose()
    } catch (error) {
      console.error('Failed to import accounts:', error)
      alert(t('batchImport.importFailed', { error: String(error) }))
    } finally {
      setLoading(false)
    }
  }

  const getPlaceholder = () => {
    switch (accountType) {
      case 'claude-api':
      case 'openai-responses':
        return t('batchImport.apiKeyPlaceholder')
      case 'claude-oauth':
      case 'gemini':
        return t('batchImport.refreshTokenPlaceholder')
      default:
        return ''
    }
  }

  return (
    <Dialog open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-[600px]">
        <DialogHeader>
          <DialogTitle>{t('batchImport.title')}</DialogTitle>
          <DialogDescription>
            {t('batchImport.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>{t('batchImport.accountType')}</Label>
            <Select value={accountType} onValueChange={(v) => setAccountType(v as AccountType)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="claude-api">Claude API</SelectItem>
                <SelectItem value="claude-oauth">Claude OAuth</SelectItem>
                <SelectItem value="gemini">Gemini</SelectItem>
                <SelectItem value="openai-responses">OpenAI Responses</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>{t('batchImport.inputLabel')}</Label>
            <Textarea
              placeholder={getPlaceholder()}
              value={input}
              onChange={(e) => {
                setInput(e.target.value)
                setValidationResult(null) // 清除之前的验证结果
              }}
              rows={10}
              className="font-mono text-sm"
            />
            <p className="text-sm text-muted-foreground">
              {t('batchImport.inputHint')}
            </p>
          </div>

          {/* 高级选项 */}
          <div className="border rounded-md">
            <button
              type="button"
              onClick={() => setShowAdvanced(!showAdvanced)}
              className="w-full flex items-center justify-between p-3 text-sm font-medium hover:bg-muted/50 transition-colors"
            >
              <span>{t('batchImport.advancedOptions')}</span>
              <span className="text-muted-foreground">{showAdvanced ? '▼' : '▶'}</span>
            </button>

            {showAdvanced && (
              <div className="p-4 pt-0 space-y-4 border-t">
                {/* 自定义 API URL */}
                <div className="space-y-2">
                  <Label htmlFor="apiUrl">{t('accounts.apiUrl')}</Label>
                  <input
                    id="apiUrl"
                    type="text"
                    value={customApiUrl}
                    onChange={(e) => setCustomApiUrl(e.target.value)}
                    placeholder={t('accounts.apiUrlPlaceholder')}
                    className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                  />
                  <p className="text-xs text-muted-foreground">{t('accounts.apiUrlDesc')}</p>
                </div>

                {/* 代理设置 */}
                <div className="space-y-3">
                  <div className="flex items-center space-x-2">
                    <input
                      type="checkbox"
                      id="useProxy"
                      checked={useProxy}
                      onChange={(e) => setUseProxy(e.target.checked)}
                      className="rounded border-gray-300"
                    />
                    <Label htmlFor="useProxy" className="cursor-pointer">{t('accounts.useProxy')}</Label>
                  </div>

                  {useProxy && (
                    <div className="space-y-3 pl-6">
                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <Label>{t('accounts.proxyType')}</Label>
                          <Select value={proxyType} onValueChange={(v) => setProxyType(v as 'socks5' | 'http')}>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value="socks5">SOCKS5</SelectItem>
                              <SelectItem value="http">HTTP</SelectItem>
                            </SelectContent>
                          </Select>
                        </div>
                      </div>

                      <div className="grid grid-cols-3 gap-3">
                        <div className="col-span-2 space-y-2">
                          <Label htmlFor="proxyHost">{t('accounts.proxyHost')}</Label>
                          <input
                            id="proxyHost"
                            type="text"
                            value={proxyHost}
                            onChange={(e) => setProxyHost(e.target.value)}
                            placeholder="127.0.0.1"
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="proxyPort">{t('accounts.proxyPort')}</Label>
                          <input
                            id="proxyPort"
                            type="number"
                            value={proxyPort}
                            onChange={(e) => setProxyPort(parseInt(e.target.value) || 1080)}
                            min="1"
                            max="65535"
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3">
                        <div className="space-y-2">
                          <Label htmlFor="proxyUsername">{t('accounts.proxyUsername')}</Label>
                          <input
                            id="proxyUsername"
                            type="text"
                            value={proxyUsername}
                            onChange={(e) => setProxyUsername(e.target.value)}
                            placeholder={t('accounts.proxyUsernamePlaceholder')}
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="proxyPassword">{t('accounts.proxyPassword')}</Label>
                          <input
                            id="proxyPassword"
                            type="password"
                            value={proxyPassword}
                            onChange={(e) => setProxyPassword(e.target.value)}
                            placeholder={t('accounts.proxyPasswordPlaceholder')}
                            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* 验证结果显示 */}
          {validationResult && (
            <div className="space-y-2">
              {validationResult.valid.length > 0 && (
                <div className="flex items-start gap-2 rounded-md bg-green-50 dark:bg-green-950 p-3 text-sm">
                  <CheckCircle2 className="h-4 w-4 text-green-600 dark:text-green-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-green-900 dark:text-green-100">
                      {t('batchImport.validCredentials', { count: validationResult.valid.length })}
                    </p>
                  </div>
                </div>
              )}

              {validationResult.duplicates.length > 0 && (
                <div className="flex items-start gap-2 rounded-md bg-yellow-50 dark:bg-yellow-950 p-3 text-sm">
                  <AlertCircle className="h-4 w-4 text-yellow-600 dark:text-yellow-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-yellow-900 dark:text-yellow-100">
                      {t('batchImport.duplicateCredentials', { count: validationResult.duplicates.length })}
                    </p>
                    <p className="text-yellow-700 dark:text-yellow-300 mt-1">
                      {t('batchImport.duplicateWarning')}
                    </p>
                  </div>
                </div>
              )}

              {validationResult.invalid.length > 0 && (
                <div className="flex items-start gap-2 rounded-md bg-red-50 dark:bg-red-950 p-3 text-sm">
                  <AlertCircle className="h-4 w-4 text-red-600 dark:text-red-400 mt-0.5 flex-shrink-0" />
                  <div className="flex-1">
                    <p className="font-medium text-red-900 dark:text-red-100">
                      {t('batchImport.invalidCredentials', { count: validationResult.invalid.length })}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="rounded-md bg-muted p-3 text-sm">
            <p className="font-medium mb-1">{t('batchImport.autoGenerateTitle')}</p>
            <ul className="list-disc list-inside space-y-1 text-muted-foreground">
              <li>{t('batchImport.autoGenerateId')}</li>
              <li>{t('batchImport.autoGenerateName')}</li>
              <li>{t('batchImport.autoGeneratePriority')}</li>
              <li>{t('batchImport.autoGenerateEnabled')}</li>
            </ul>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>
            {t('common.cancel')}
          </Button>
          <Button
            variant="secondary"
            onClick={handleValidate}
            disabled={loading || !input.trim()}
          >
            {t('batchImport.validate')}
          </Button>
          <Button onClick={handleImport} disabled={loading || !input.trim()}>
            {loading ? t('batchImport.importing') : t('batchImport.import')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
