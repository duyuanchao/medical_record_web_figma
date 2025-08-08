import React, { useState, useEffect, useCallback, useRef } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './components/ui/card'
import { Button } from './components/ui/button'
import { Input } from './components/ui/input'
import { Textarea } from './components/ui/textarea'
import { Label } from './components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from './components/ui/tabs'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from './components/ui/dialog'
import { Badge } from './components/ui/badge'
import { Separator } from './components/ui/separator'
import { Alert, AlertDescription } from './components/ui/alert'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from './components/ui/select'
import { Calendar } from './components/ui/calendar'
import { Popover, PopoverContent, PopoverTrigger } from './components/ui/popover'
import { toast } from 'sonner@2.0.3'
import { supabase } from './utils/supabase/client'
import ImageUpload from './components/ImageUpload'
import MedicalHistoryCalendar from './components/MedicalHistoryCalendar'
import { 
  Users, 
  Plus, 
  FileText, 
  MessageCircle, 
  BarChart3, 
  Calendar as CalendarIcon,
  User,
  Stethoscope,
  Pill,
  Activity,
  TrendingUp,
  Clock,
  Search,
  LogOut,
  UserPlus,
  Edit,
  Trash2,
  Database,
  RefreshCw,
  Trash,
  AlertTriangle,
  Loader2,
  Image as ImageIcon,
  ScanText,
  Bot,
  Send
} from 'lucide-react'
import { projectId, publicAnonKey } from './utils/supabase/info'
import { cn } from './lib/utils'

// Types
interface User {
  id: string
  email: string
  name: string
}

interface FamilyMember {
  id: string
  name: string
  relationship: string
  dateOfBirth: string
  gender: string
  bloodType?: string
  allergies?: string
  chronicConditions?: string
}

interface MedicalRecord {
  id: string
  familyMemberId: string
  familyMemberName: string
  visitDate: string
  hospital: string
  doctor: string
  department: string
  symptoms: string
  diagnosis: string
  prescription: string
  notes?: string
  followUpDate?: string
  images?: string[] // Array of image IDs
}

interface ChatMessage {
  id: string
  question: string
  answer: string
  timestamp: string
}

interface HealthStats {
  totalRecords: number
  totalFamilyMembers: number
  recentVisits: number
  commonSymptoms: Record<string, number>
}

interface ImageInfo {
  id: string
  url: string
  name: string
}

// Utility functions with safe checks
const safeFormatDate = (date: Date | string | null | undefined): string => {
  if (!date) return '未知日期'
  try {
    const d = new Date(date)
    if (isNaN(d.getTime())) return '无效日期'
    return d.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).replace(/\//g, '年').replace(/年(\d{2})年/, '年$1月') + '日'
  } catch (error) {
    console.error('Date formatting error:', error)
    return '日期格式错误'
  }
}

const safeFormatDateTime = (date: Date | string | null | undefined): string => {
  if (!date) return '未知时间'
  try {
    const d = new Date(date)
    if (isNaN(d.getTime())) return '无效时间'
    return d.toLocaleString('zh-CN', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    }).replace(/\//g, '年').replace(/年(\d{2})年/, '年$1月').replace(/,/, '').replace(/(\d{2}):(\d{2})/, ' $1:$2') + '日'
  } catch (error) {
    console.error('DateTime formatting error:', error)
    return '时间格式错误'
  }
}

const formatDateForInput = (date: Date | null | undefined): string => {
  if (!date) return ''
  try {
    return date.toISOString().split('T')[0]
  } catch (error) {
    console.error('Date input formatting error:', error)
    return ''
  }
}

// Safe data validation functions
const isValidUser = (user: any): user is User => {
  return user && typeof user.id === 'string' && typeof user.email === 'string'
}

const isValidFamilyMember = (member: any): member is FamilyMember => {
  return member && 
         typeof member.id === 'string' && 
         typeof member.name === 'string' && 
         typeof member.relationship === 'string'
}

const isValidMedicalRecord = (record: any): record is MedicalRecord => {
  return record && 
         typeof record.id === 'string' && 
         typeof record.familyMemberId === 'string' &&
         typeof record.familyMemberName === 'string'
}

const isValidChatMessage = (chat: any): chat is ChatMessage => {
  return chat && 
         typeof chat.id === 'string' && 
         typeof chat.question === 'string' && 
         typeof chat.answer === 'string'
}

// Medical Record AI Assistant Component
interface MedicalRecordAIAssistantProps {
  record: MedicalRecord
  accessToken: string
  trigger: React.ReactNode
}

function MedicalRecordAIAssistant({ record, accessToken, trigger }: MedicalRecordAIAssistantProps) {
  const [isOpen, setIsOpen] = useState(false)
  const [question, setQuestion] = useState('')
  const [isAsking, setIsAsking] = useState(false)
  const [conversation, setConversation] = useState<Array<{question: string, answer: string, timestamp: string}>>([])

  const askRecordSpecificAI = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!question.trim()) {
      toast.error('请输入问题')
      return
    }
    
    setIsAsking(true)
    try {
      // 构建病例记录的上下文信息
      const recordContext = `
患者病例信息：
- 患者姓名：${record.familyMemberName}
- 就诊日期：${record.visitDate ? safeFormatDate(record.visitDate) : '未知'}
- 就诊医院：${record.hospital}
- 就诊科室：${record.department}
- 接诊医生：${record.doctor}
- 主要症状：${record.symptoms}
- 诊断结果：${record.diagnosis}
- 处方用药：${record.prescription}
${record.notes ? `- 备注说明：${record.notes}` : ''}
${record.followUpDate ? `- 复诊日期：${safeFormatDate(record.followUpDate)}` : ''}

基于以上病例信息，请回答用户的问题。请提供专业、准确的医疗建议，但务必提醒用户这些建议仅供参考，具体治疗方案需要咨询专业医生。
      `.trim()

      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/ai/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          question: question,
          context: recordContext
        })
      })
      
      if (response.ok) {
        const data = await response.json()
        if (data && data.answer) {
          const newMessage = {
            question: question,
            answer: data.answer,
            timestamp: new Date().toISOString()
          }
          
          setConversation(prev => [newMessage, ...prev])
          setQuestion('')
          
          // Check if this was a fallback response
          if (data.answer.includes('AI服务当前不可用')) {
            toast.warning('AI服务暂时不可用，已提供一般性建议')
          } else {
            toast.success('AI助手回答完成')
          }
        }
      } else {
        const errorData = await response.json().catch(() => ({ error: 'AI服务暂时不可用' }))
        throw new Error(errorData.error || 'AI服务暂时不可用')
      }
    } catch (error: any) {
      console.error('Record AI ask error:', error)
      toast.error(error.message || 'AI助手出现问题')
    } finally {
      setIsAsking(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {trigger}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[700px] max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Bot className="h-5 w-5 text-blue-600" />
            病例AI助手 - {record.familyMemberName}
          </DialogTitle>
          <DialogDescription>
            基于该病例记录信息，为您提供针对性的医疗咨询和建议
          </DialogDescription>
        </DialogHeader>

        {/* Patient Information Summary */}
        <div className="bg-blue-50 p-3 rounded-lg border text-sm">
          <div className="grid grid-cols-2 gap-2">
            <div><strong>患者：</strong>{record.familyMemberName}</div>
            <div><strong>就诊日期：</strong>{record.visitDate ? safeFormatDate(record.visitDate) : '未知'}</div>
            <div><strong>医院：</strong>{record.hospital}</div>
            <div><strong>科室：</strong>{record.department}</div>
          </div>
          <div className="mt-2">
            <div><strong>诊断：</strong>{record.diagnosis}</div>
          </div>
        </div>

        {/* Chat Interface */}
        <div className="flex-1 flex flex-col min-h-0">
          {/* Conversation History */}
          <div className="flex-1 overflow-y-auto space-y-4 p-2">
            {conversation.length > 0 ? (
              conversation.map((chat, index) => (
                <div key={index} className="space-y-2">
                  <div className="bg-blue-50 p-3 rounded-lg">
                    <p className="text-sm text-blue-900 mb-1">您的问题：</p>
                    <p className="text-sm text-blue-800">{chat.question}</p>
                  </div>
                  <div className="bg-green-50 p-3 rounded-lg">
                    <p className="text-sm text-green-900 mb-1">AI助手回答：</p>
                    <p className="text-sm text-green-800 whitespace-pre-wrap">{chat.answer}</p>
                  </div>
                  <p className="text-xs text-gray-500 text-right">
                    {safeFormatDateTime(chat.timestamp)}
                  </p>
                  {index < conversation.length - 1 && <Separator />}
                </div>
              ))
            ) : (
              <div className="text-center py-8">
                <Bot className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                <p className="text-gray-500 mb-2">针对这个病例记录，您可以咨询：</p>
                <div className="text-sm text-gray-400 space-y-1">
                  <p>• 这个诊断的详细说明和注意事项</p>
                  <p>• 处方药物的作用机制和副作用</p>
                  <p>• 症状的可能原因和预防措施</p>
                  <p>• 复诊建议和后续治疗方案</p>
                  <p>• 生活方式调整建议</p>
                </div>
              </div>
            )}
          </div>

          {/* Input Form */}
          <div className="border-t pt-4 mt-4">
            <form onSubmit={askRecordSpecificAI} className="flex gap-2">
              <Input
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="针对这个病例记录，请输入您想咨询的问题..."
                disabled={isAsking}
                className="flex-1"
              />
              <Button 
                type="submit" 
                disabled={isAsking || !question.trim()}
                size="sm"
              >
                {isAsking ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Send className="h-4 w-4" />
                )}
              </Button>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

export default function MedicalRecordsApp() {
  const [user, setUser] = useState<User | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [activeTab, setActiveTab] = useState('dashboard')
  
  // Auth states
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login')
  const [authForm, setAuthForm] = useState({ email: '', password: '', name: '' })
  
  // Family members
  const [familyMembers, setFamilyMembers] = useState<FamilyMember[]>([])
  const [showAddMemberDialog, setShowAddMemberDialog] = useState(false)
  const [memberForm, setMemberForm] = useState<Partial<FamilyMember>>({})
  const [loadingFamily, setLoadingFamily] = useState(false)
  const [familyError, setFamilyError] = useState<string | null>(null)
  
  // Medical records
  const [medicalRecords, setMedicalRecords] = useState<MedicalRecord[]>([])
  const [showAddRecordDialog, setShowAddRecordDialog] = useState(false)
  const [showEditRecordDialog, setShowEditRecordDialog] = useState(false)
  const [editingRecord, setEditingRecord] = useState<MedicalRecord | null>(null)
  const [recordForm, setRecordForm] = useState<Partial<MedicalRecord>>({})
  const [selectedDate, setSelectedDate] = useState<Date>(new Date())
  const [selectedFollowUpDate, setSelectedFollowUpDate] = useState<Date>()
  const [loadingRecords, setLoadingRecords] = useState(false)
  const [recordsError, setRecordsError] = useState<string | null>(null)
  const [isUpdatingRecord, setIsUpdatingRecord] = useState(false)
  
  // AI Assistant
  const [chatHistory, setChatHistory] = useState<ChatMessage[]>([])
  const [currentQuestion, setCurrentQuestion] = useState('')
  const [isAsking, setIsAsking] = useState(false)
  const [loadingChat, setLoadingChat] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  
  // Stats
  const [stats, setStats] = useState<HealthStats | null>(null)
  const [loadingStats, setLoadingStats] = useState(false)
  const [statsError, setStatsError] = useState<string | null>(null)
  
  // Search and filters
  const [searchTerm, setSearchTerm] = useState('')
  const [selectedMemberFilter, setSelectedMemberFilter] = useState<string>('all')
  
  // Mock data states
  const [isGeneratingMock, setIsGeneratingMock] = useState(false)
  const [isClearingData, setIsClearingData] = useState(false)
  const [isTestingSignature, setIsTestingSignature] = useState(false)

  // Image states
  const [recordImages, setRecordImages] = useState<{[recordId: string]: ImageInfo[]}>({})

  // Recent records detail dialog state
  const [selectedRecentRecord, setSelectedRecentRecord] = useState<MedicalRecord | null>(null)

  // Refs for cleanup
  const abortControllerRef = useRef<AbortController | null>(null)

  // Cleanup function
  const cleanup = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
  }, [])

  useEffect(() => {
    checkAuthSession()
    return cleanup
  }, [cleanup])

  useEffect(() => {
    if (user && accessToken) {
      console.log('User logged in, loading data for user:', user.id)
      loadAllData()
    }
  }, [user, accessToken])

  // 调试用：监控重要状态变化
  useEffect(() => {
    console.log('=== 状态变化监控 ===')
    console.log('家庭成员数量:', familyMembers.length)
    console.log('添加记录对话框状态:', showAddRecordDialog)
    console.log('正在加载家庭成员:', loadingFamily)
    console.log('家庭成员错误:', familyError)
  }, [familyMembers.length, showAddRecordDialog, loadingFamily, familyError])

  const loadAllData = useCallback(async () => {
    if (!user || !accessToken) return
    
    try {
      await Promise.allSettled([
        loadFamilyMembers(),
        loadMedicalRecords(),
        loadChatHistory(),
        loadStats()
      ])
    } catch (error) {
      console.error('Error loading all data:', error)
    }
  }, [user, accessToken])

  const checkAuthSession = async () => {
    try {
      console.log('Checking auth session...')
      const { data: { session }, error } = await supabase.auth.getSession()
      
      if (error) {
        console.error('Session check error:', error)
        setLoading(false)
        return
      }
      
      console.log('Session data:', session)
      
      if (session?.access_token && session?.user && isValidUser(session.user)) {
        setAccessToken(session.access_token)
        setUser({
          id: session.user.id,
          email: session.user.email || '',
          name: session.user.user_metadata?.name || ''
        })
        console.log('User authenticated:', session.user.id)
      } else {
        console.log('No active session found')
      }
    } catch (error) {
      console.error('Session check unexpected error:', error)
    } finally {
      setLoading(false)
    }
  }

  const handleAuth = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!authForm.email || !authForm.password) {
      toast.error('请填写邮箱和密��')
      return
    }
    
    if (authMode === 'signup' && !authForm.name) {
      toast.error('请填写姓名')
      return
    }
    
    try {
      if (authMode === 'signup') {
        console.log('Attempting signup...')
        const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/auth/signup`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${publicAnonKey}`
          },
          body: JSON.stringify(authForm)
        })
        
        console.log('Signup response status:', response.status)
        
        if (!response.ok) {
          const error = await response.json().catch(() => ({ error: '注册失败' }))
          console.error('Signup error:', error)
          throw new Error(error.error || '注册失败')
        }
        
        toast.success('注册成功，正在为您登录...')
        
        // Auto-login after signup
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authForm.email,
          password: authForm.password
        })
        
        if (error) {
          console.error('Auto-login error:', error)
          throw error
        }
        
        if (data.session && data.user && isValidUser(data.user)) {
          setAccessToken(data.session.access_token)
          setUser({
            id: data.user.id,
            email: data.user.email || '',
            name: authForm.name
          })
          console.log('User registered and logged in:', data.user.id)
        }
      } else {
        console.log('Attempting login...')
        const { data, error } = await supabase.auth.signInWithPassword({
          email: authForm.email,
          password: authForm.password
        })
        
        if (error) {
          console.error('Login error:', error)
          throw error
        }
        
        if (data.session && data.user && isValidUser(data.user)) {
          setAccessToken(data.session.access_token)
          setUser({
            id: data.user.id,
            email: data.user.email || '',
            name: data.user.user_metadata?.name || ''
          })
          console.log('User logged in:', data.user.id)
          toast.success('登录成功')
        }
      }
    } catch (error: any) {
      console.error('Auth error:', error)
      toast.error(error.message || '认证失败')
    }
  }

  const handleLogout = async () => {
    try {
      await supabase.auth.signOut()
      setUser(null)
      setAccessToken(null)
      setFamilyMembers([])
      setMedicalRecords([])
      setChatHistory([])
      setStats(null)
      setRecordImages({})
      toast.success('已退出登录')
    } catch (error) {
      console.error('Logout error:', error)
      toast.error('退出登录失败')
    }
  }

  const generateMockData = async () => {
    if (!accessToken) {
      toast.error('请先登录')
      return
    }
    
    setIsGeneratingMock(true)
    console.log('=== 前端：开始生成测试数据 ===')
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/mock/generate`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        }
      })
      
      console.log('Mock generation response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('Mock data response:', data)
        
        if (data.success) {
          toast.success(`✅ 测试数据生成成功！
📋 家庭成员：${data.data?.familyMembers || 0}个
🏥 医疗记录：${data.data?.medicalRecords || 0}条
🤖 AI对话：${data.data?.chatHistory || 0}条

验证数据：
- 实际存储家庭成员：${data.verification?.familyMembers || 0}个
- 实际存储医疗记录：${data.verification?.medicalRecords || 0}条
- 实际存储AI对话：${data.verification?.chatHistory || 0}条`)
          
          console.log('=== 前端：开始重新加载所有数据 ===')
          
          // Clear current state first
          setFamilyMembers([])
          setMedicalRecords([])
          setChatHistory([])
          setStats(null)
          setRecordImages({})
          
          // Set loading states
          setLoadingFamily(true)
          setLoadingRecords(true)
          setLoadingChat(true)
          setLoadingStats(true)
          
          // Wait for backend to fully process the data
          console.log('等待后端处理完成...')
          await new Promise(resolve => setTimeout(resolve, 2000))
          
          // Force refresh all data in sequence
          await loadAllData()
          
          console.log('=== 前端：数据重新加载完成 ===')
          toast.success('🔄 数据已刷新到最新状态')
        } else {
          throw new Error(data.error || '生成失败')
        }
      } else {
        const error = await response.json().catch(() => ({ error: '生成失败' }))
        console.error('Mock generation error:', error)
        throw new Error(error.error || '生成失败')
      }
    } catch (error: any) {
      console.error('Mock generation failed:', error)
      toast.error(`❌ 生成测试数据失败: ${error.message}`)
    } finally {
      setIsGeneratingMock(false)
    }
  }

  const clearAllData = async () => {
    if (!accessToken) {
      toast.error('请先登录')
      return
    }
    
    setIsClearingData(true)
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/mock/clear`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        toast.success(`所有数据已清除！\n家庭成员：${data.deleted?.familyMembers || 0}个\n医疗记录：${data.deleted?.medicalRecords || 0}条\n对话记录：${data.deleted?.chatHistory || 0}条`)
        
        // Clear local state immediately
        setFamilyMembers([])
        setMedicalRecords([])
        setChatHistory([])
        setStats(null)
        setRecordImages({})
        
        // Reload all data to reflect cleared state
        await loadAllData()
      } else {
        const error = await response.json().catch(() => ({ error: '清除失败' }))
        throw new Error(error.error || '清除失败')
      }
    } catch (error: any) {
      console.error('Clear data error:', error)
      toast.error(error.message || '清除数据失败')
    } finally {
      setIsClearingData(false)
    }
  }

  const testAI = async () => {
    if (!accessToken) {
      toast.error('请先登录')
      return
    }
    
    setIsTestingSignature(true)
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/test/ai`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        }
      })
      
      if (response.ok) {
        const data = await response.json()
        console.group('🤖 阿里云AI API测试结果')
        console.log('测试成功:', data.success)
        console.log('AI响应:', data.response)
        console.log('Token使用情况:', data.usage)
        console.groupEnd()
        
        toast.success('✅ AI API测试成功！请查看控制台了解详细信息')
      } else {
        const error = await response.json().catch(() => ({ error: 'AI API测试失败' }))
        throw new Error(error.error || 'AI API测试失败')
      }
    } catch (error: any) {
      console.error('AI API测试错误:', error)
      toast.error(error.message || 'AI API测试失败')
    } finally {
      setIsTestingSignature(false)
    }
  }

  const loadFamilyMembers = async () => {
    if (!accessToken) {
      console.log('No access token for loading family members')
      return
    }
    
    setLoadingFamily(true)
    setFamilyError(null)
    console.log('Loading family members...')
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/family`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      
      console.log('Family members response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('Family members response data:', data)
        
        if (data && Array.isArray(data.members)) {
          const validMembers = data.members.filter(isValidFamilyMember)
          console.log('Valid family members:', validMembers.length)
          setFamilyMembers(validMembers)
        } else {
          console.warn('Invalid family members data structure')
          setFamilyMembers([])
        }
      } else {
        const error = await response.json().catch(() => ({ error: '加载失败' }))
        console.error('Failed to load family members:', error)
        setFamilyError(error.error || '加载失败')
      }
    } catch (error) {
      console.error('Family members network error:', error)
      setFamilyError('网络错误')
    } finally {
      setLoadingFamily(false)
    }
  }

  const addFamilyMember = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!memberForm.name || !memberForm.relationship || !memberForm.gender || !memberForm.dateOfBirth) {
      toast.error('请填写所有必填信息')
      return
    }
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/family/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify(memberForm)
      })
      
      if (response.ok) {
        await Promise.allSettled([loadFamilyMembers(), loadStats()])
        setShowAddMemberDialog(false)
        setMemberForm({})
        toast.success('家庭成员添加成功')
      } else {
        const error = await response.json().catch(() => ({ error: '添加失败' }))
        throw new Error(error.error || '添加失败')
      }
    } catch (error: any) {
      console.error('Add family member error:', error)
      toast.error(error.message || '添加家庭成员失败')
    }
  }

  const loadMedicalRecords = async () => {
    if (!accessToken) {
      console.log('No access token for loading medical records')
      return
    }
    
    setLoadingRecords(true)
    setRecordsError(null)
    console.log('Loading medical records...')
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/records`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      
      console.log('Medical records response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('Medical records response data:', data)
        
        if (data && Array.isArray(data.records)) {
          const validRecords = data.records.filter(isValidMedicalRecord)
          console.log('Valid medical records:', validRecords.length)
          setMedicalRecords(validRecords)
          
          // Load images for each record
          if (validRecords.length > 0) {
            await loadRecordImages(validRecords)
          }
        } else {
          console.warn('Invalid medical records data structure')
          setMedicalRecords([])
        }
      } else {
        const error = await response.json().catch(() => ({ error: '加载失败' }))
        console.error('Failed to load medical records:', error)
        setRecordsError(error.error || '加载失败')
      }
    } catch (error) {
      console.error('Medical records network error:', error)
      setRecordsError('网络错误')
    } finally {
      setLoadingRecords(false)
    }
  }

  const loadRecordImages = async (records: MedicalRecord[]) => {
    if (!accessToken || !Array.isArray(records)) return
    
    try {
      const imagePromises = records
        .filter(record => isValidMedicalRecord(record) && record.images && Array.isArray(record.images) && record.images.length > 0)
        .map(async (record) => {
          const images = await Promise.allSettled(
            record.images!.map(async (imageId) => {
              try {
                const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/images/${imageId}`, {
                  headers: { 'Authorization': `Bearer ${accessToken}` }
                })
                
                if (response.ok) {
                  const imageData = await response.json()
                  return {
                    id: imageId,
                    url: imageData.url,
                    name: imageData.metadata?.originalName || 'image'
                  }
                }
                return null
              } catch (error) {
                console.error('Error loading image:', error)
                return null
              }
            })
          )
          
          const validImages = images
            .filter(result => result.status === 'fulfilled' && result.value !== null)
            .map(result => (result as PromiseFulfilledResult<ImageInfo | null>).value!)
          
          return {
            recordId: record.id,
            images: validImages
          }
        })
      
      const imageResults = await Promise.allSettled(imagePromises)
      const imageMap: {[recordId: string]: ImageInfo[]} = {}
      
      imageResults.forEach(result => {
        if (result.status === 'fulfilled') {
          imageMap[result.value.recordId] = result.value.images
        }
      })
      
      setRecordImages(imageMap)
    } catch (error) {
      console.error('Error loading record images:', error)
    }
  }

  const addMedicalRecord = async (e: React.FormEvent) => {
    e.preventDefault()
    
    if (!recordForm.familyMemberId || !recordForm.hospital || !recordForm.doctor || 
        !recordForm.department || !recordForm.symptoms || !recordForm.diagnosis || 
        !recordForm.prescription) {
      toast.error('请填写所有必填信息')
      return
    }
    
    try {
      const selectedMember = familyMembers.find(m => m.id === recordForm.familyMemberId)
      if (!selectedMember) {
        toast.error('请选择有效的家庭成员')
        return
      }
      
      const recordData = {
        ...recordForm,
        familyMemberName: selectedMember.name,
        visitDate: formatDateForInput(selectedDate),
        followUpDate: selectedFollowUpDate ? formatDateForInput(selectedFollowUpDate) : undefined
      }
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/records/add`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify(recordData)
      })
      
      if (response.ok) {
        await Promise.allSettled([loadMedicalRecords(), loadStats()])
        setShowAddRecordDialog(false)
        setRecordForm({})
        setSelectedDate(new Date())
        setSelectedFollowUpDate(undefined)
        toast.success('病例记录添加成功')
      } else {
        const error = await response.json().catch(() => ({ error: '添加失败' }))
        throw new Error(error.error || '添加失败')
      }
    } catch (error: any) {
      console.error('Add medical record error:', error)
      toast.error(error.message || '添加病例记录失败')
    }
  }

  const editMedicalRecord = (record: MedicalRecord) => {
    if (!isValidMedicalRecord(record)) {
      toast.error('无效的病例记录')
      return
    }
    
    setEditingRecord(record)
    setRecordForm({
      familyMemberId: record.familyMemberId,
      hospital: record.hospital,
      doctor: record.doctor,
      department: record.department,
      symptoms: record.symptoms,
      diagnosis: record.diagnosis,
      prescription: record.prescription,
      notes: record.notes,
      images: record.images || []
    })
    
    try {
      setSelectedDate(new Date(record.visitDate))
      setSelectedFollowUpDate(record.followUpDate ? new Date(record.followUpDate) : undefined)
    } catch (error) {
      console.error('Date parsing error:', error)
      setSelectedDate(new Date())
      setSelectedFollowUpDate(undefined)
    }
    
    setShowEditRecordDialog(true)
  }

  const updateMedicalRecord = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!editingRecord || !isValidMedicalRecord(editingRecord)) {
      toast.error('无效的病例记录')
      return
    }
    
    if (!recordForm.familyMemberId || !recordForm.hospital || !recordForm.doctor || 
        !recordForm.department || !recordForm.symptoms || !recordForm.diagnosis || 
        !recordForm.prescription) {
      toast.error('请填写所有必填信息')
      return
    }
    
    setIsUpdatingRecord(true)
    try {
      const selectedMember = familyMembers.find(m => m.id === recordForm.familyMemberId)
      if (!selectedMember) {
        toast.error('请选择有效的家庭成员')
        return
      }
      
      const recordData = {
        ...recordForm,
        familyMemberName: selectedMember.name,
        visitDate: formatDateForInput(selectedDate),
        followUpDate: selectedFollowUpDate ? formatDateForInput(selectedFollowUpDate) : undefined
      }
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/records/${editingRecord.id}`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify(recordData)
      })
      
      if (response.ok) {
        await Promise.allSettled([loadMedicalRecords(), loadStats()])
        setShowEditRecordDialog(false)
        setEditingRecord(null)
        setRecordForm({})
        setSelectedDate(new Date())
        setSelectedFollowUpDate(undefined)
        toast.success('病例记录更新成功')
      } else {
        const error = await response.json().catch(() => ({ error: '更新失败' }))
        throw new Error(error.error || '更新失败')
      }
    } catch (error: any) {
      console.error('Update medical record error:', error)
      toast.error(error.message || '更新病例记录失败')
    } finally {
      setIsUpdatingRecord(false)
    }
  }

  const handleImageAnalyzed = (analysis: any) => {
    // Auto-fill form with AI analysis results
    if (analysis && typeof analysis === 'object') {
      if (analysis.hospital) setRecordForm(prev => ({ ...prev, hospital: analysis.hospital }))
      if (analysis.department) setRecordForm(prev => ({ ...prev, department: analysis.department }))
      if (analysis.doctor) setRecordForm(prev => ({ ...prev, doctor: analysis.doctor }))
      if (analysis.symptoms) setRecordForm(prev => ({ ...prev, symptoms: analysis.symptoms }))
      if (analysis.diagnosis) setRecordForm(prev => ({ ...prev, diagnosis: analysis.diagnosis }))
      if (analysis.prescription) setRecordForm(prev => ({ ...prev, prescription: analysis.prescription }))
      if (analysis.notes) setRecordForm(prev => ({ ...prev, notes: analysis.notes }))
      
      // Handle dates
      if (analysis.visitDate) {
        try {
          const visitDate = new Date(analysis.visitDate)
          if (!isNaN(visitDate.getTime())) {
            setSelectedDate(visitDate)
          }
        } catch (error) {
          console.error('Invalid visit date:', analysis.visitDate)
        }
      }
      
      if (analysis.followUpDate) {
        try {
          const followUpDate = new Date(analysis.followUpDate)
          if (!isNaN(followUpDate.getTime())) {
            setSelectedFollowUpDate(followUpDate)
          }
        } catch (error) {
          console.error('Invalid follow-up date:', analysis.followUpDate)
        }
      }
    }
  }

  const handleImagesChange = (imageIds: string[]) => {
    if (Array.isArray(imageIds)) {
      setRecordForm(prev => ({ ...prev, images: imageIds }))
    }
  }

  const loadChatHistory = async () => {
    if (!accessToken) {
      console.log('No access token for loading chat history')
      return
    }
    
    setLoadingChat(true)
    setChatError(null)
    console.log('Loading chat history...')
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/ai/history`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      
      console.log('Chat history response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('Chat history response data:', data)
        
        if (data && Array.isArray(data.history)) {
          const validChats = data.history.filter(isValidChatMessage)
          console.log('Valid chat history:', validChats.length)
          setChatHistory(validChats)
        } else {
          console.warn('Invalid chat history data structure')
          setChatHistory([])
        }
      } else {
        const error = await response.json().catch(() => ({ error: '加载失败' }))
        console.error('Failed to load chat history:', error)
        setChatError(error.error || '加载失败')
      }
    } catch (error) {
      console.error('Chat history network error:', error)
      setChatError('网络错误')
    } finally {
      setLoadingChat(false)
    }
  }

  const askAI = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!currentQuestion.trim()) {
      toast.error('请输入问题')
      return
    }
    
    setIsAsking(true)
    try {
      const validMembers = familyMembers.filter(isValidFamilyMember)
      const context = validMembers.length > 0 
        ? `用户的家庭成员：${validMembers.map(m => `${m.name}(${m.relationship})`).join(', ')}`
        : '暂无家庭成员信息'
      
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/ai/ask`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          question: currentQuestion,
          context: context
        })
      })
      
      if (response.ok) {
        const data = await response.json()
        if (data && data.answer) {
          setChatHistory(prev => [{
            id: crypto.randomUUID(),
            question: currentQuestion,
            answer: data.answer,
            timestamp: new Date().toISOString()
          }, ...prev])
          setCurrentQuestion('')
          
          // Check if this was a fallback response
          if (data.answer.includes('AI服务当前不可用')) {
            toast.warning('AI服务暂时不可用，已提供一般性建议')
          } else {
            toast.success('AI助手回答完成')
          }
        }
      } else {
        const errorData = await response.json().catch(() => ({ error: 'AI服务暂时不可用' }))
        throw new Error(errorData.error || 'AI服务暂时不可用')
      }
    } catch (error: any) {
      console.error('Ask AI error:', error)
      toast.error(error.message || 'AI助手出现问题')
    } finally {
      setIsAsking(false)
    }
  }

  const loadStats = async () => {
    if (!accessToken) {
      console.log('No access token for loading stats')
      return
    }
    
    setLoadingStats(true)
    setStatsError(null)
    console.log('Loading stats...')
    
    try {
      const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/stats`, {
        headers: { 'Authorization': `Bearer ${accessToken}` }
      })
      
      console.log('Stats response status:', response.status)
      
      if (response.ok) {
        const data = await response.json()
        console.log('Stats response data:', data)
        
        if (data && data.stats && typeof data.stats === 'object') {
          console.log('Stats details:', {
            totalFamilyMembers: data.stats.totalFamilyMembers,
            totalRecords: data.stats.totalRecords,
            recentVisits: data.stats.recentVisits,
            commonSymptomsCount: data.stats.commonSymptoms ? Object.keys(data.stats.commonSymptoms).length : 0
          })
          setStats(data.stats)
        } else {
          console.warn('Invalid stats data structure')
          setStats(null)
        }
      } else {
        const error = await response.json().catch(() => ({ error: '加载失败' }))
        console.error('Failed to load stats:', error)
        setStatsError(error.error || '加载失败')
      }
    } catch (error) {
      console.error('Stats network error:', error)
      setStatsError('网络错误')
    } finally {
      setLoadingStats(false)
    }
  }

  const refreshAllData = async () => {
    if (!user || !accessToken) {
      toast.error('请先登录')
      return
    }
    
    console.log('=== 手动刷新所有数据 ===')
    setLoadingFamily(true)
    setLoadingRecords(true)
    setLoadingChat(true)
    setLoadingStats(true)
    
    try {
      await loadAllData()
      console.log('手动刷新完成')
      toast.success('数据已刷新')
    } catch (error) {
      console.error('手动刷新错误:', error)
      toast.error('刷新失败')
    }
  }

  const filteredRecords = medicalRecords.filter(record => {
    if (!isValidMedicalRecord(record)) return false
    
    const searchFields = [
      record.symptoms || '',
      record.diagnosis || '',
      record.hospital || '',
      record.doctor || '',
      record.familyMemberName || ''
    ]
    
    const matchesSearch = searchTerm === '' || 
      searchFields.some(field => field.toLowerCase().includes(searchTerm.toLowerCase()))
    
    const matchesMember = selectedMemberFilter === 'all' || record.familyMemberId === selectedMemberFilter
    
    return matchesSearch && matchesMember
  })

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100">
        <div className="text-center">
          <div className="animate-spin rounded-full h-32 w-32 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-600">正在加载应用...</p>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
        <Card className="w-full max-w-md">
          <CardHeader className="text-center">
            <CardTitle className="flex items-center justify-center gap-2">
              <Stethoscope className="h-6 w-6 text-blue-600" />
              家庭病例管理
            </CardTitle>
            <CardDescription>
              {authMode === 'login' ? '登录您的账户' : '创建新账户'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleAuth} className="space-y-4">
              {authMode === 'signup' && (
                <div className="space-y-2">
                  <Label htmlFor="name">姓名</Label>
                  <Input
                    id="name"
                    type="text"
                    value={authForm.name}
                    onChange={(e) => setAuthForm(prev => ({ ...prev, name: e.target.value }))}
                    required
                  />
                </div>
              )}
              <div className="space-y-2">
                <Label htmlFor="email">邮箱</Label>
                <Input
                  id="email"
                  type="email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm(prev => ({ ...prev, email: e.target.value }))}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">密码</Label>
                <Input
                  id="password"
                  type="password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm(prev => ({ ...prev, password: e.target.value }))}
                  required
                />
              </div>
              <Button type="submit" className="w-full">
                {authMode === 'login' ? '登录' : '注册'}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={() => setAuthMode(authMode === 'login' ? 'signup' : 'login')}
              >
                {authMode === 'login' ? '没有账户？点击注册' : '已有账户？点击登录'}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100">
      {/* Header */}
      <header className="bg-white shadow-sm border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-2">
              <Stethoscope className="h-8 w-8 text-blue-600" />
              <h1 className="text-xl">家庭病例管理系统</h1>
            </div>
            <div className="flex items-center gap-4">
              <span className="text-sm text-gray-600">欢迎，{user.name}</span>
              <Button variant="outline" size="sm" onClick={handleLogout}>
                <LogOut className="h-4 w-4 mr-2" />
                退出
              </Button>
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="dashboard" className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              仪表盘
            </TabsTrigger>
            <TabsTrigger value="family" className="flex items-center gap-2">
              <Users className="h-4 w-4" />
              家庭成员
              {loadingFamily && <Loader2 className="h-3 w-3 animate-spin ml-1" />}
            </TabsTrigger>
            <TabsTrigger value="records" className="flex items-center gap-2">
              <FileText className="h-4 w-4" />
              病例记录
              {loadingRecords && <Loader2 className="h-3 w-3 animate-spin ml-1" />}
            </TabsTrigger>
            <TabsTrigger value="ai" className="flex items-center gap-2">
              <MessageCircle className="h-4 w-4" />
              AI助手
              {loadingChat && <Loader2 className="h-3 w-3 animate-spin ml-1" />}
            </TabsTrigger>
          </TabsList>

          {/* Dashboard Tab */}
          <TabsContent value="dashboard" className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm">家庭成员</CardTitle>
                  <Users className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl">
                    {loadingStats ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      stats?.totalFamilyMembers || 0
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">已添加成员数量</p>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm">病例记录</CardTitle>
                  <FileText className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl">
                    {loadingStats ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      stats?.totalRecords || 0
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">总记录数量</p>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm">近期就诊</CardTitle>
                  <Activity className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl">
                    {loadingStats ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      stats?.recentVisits || 0
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">近30天就诊次数</p>
                </CardContent>
              </Card>
              
              <Card>
                <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                  <CardTitle className="text-sm">常见症状</CardTitle>
                  <TrendingUp className="h-4 w-4 text-muted-foreground" />
                </CardHeader>
                <CardContent>
                  <div className="text-2xl">
                    {loadingStats ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      stats?.commonSymptoms ? Object.keys(stats.commonSymptoms).length : 0
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">症状类型数量</p>
                </CardContent>
              </Card>
            </div>

            {/* Medical History Calendar */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Medical History Calendar */}
              <MedicalHistoryCalendar 
                records={medicalRecords.filter(isValidMedicalRecord)} 
                isLoading={loadingRecords}
              />
              
              {/* Recent Records */}
              <Card>
                <CardHeader>
                  <CardTitle>最近的病例记录</CardTitle>
                  <CardDescription>最新的5条就诊记录</CardDescription>
                </CardHeader>
                <CardContent>
                  {loadingRecords ? (
                    <div className="text-center py-8">
                      <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                      <p className="text-gray-500">加载中...</p>
                    </div>
                  ) : medicalRecords.slice(0, 5).length > 0 ? (
                    <div className="space-y-4">
                      {medicalRecords.slice(0, 5).map((record) => {
                        if (!isValidMedicalRecord(record)) return null
                        
                        return (
                          <div 
                            key={record.id} 
                            className="flex items-center justify-between p-4 bg-gray-50 rounded-lg cursor-pointer hover:bg-gray-100 transition-colors"
                            onClick={() => setSelectedRecentRecord(record)}
                          >
                            <div className="flex-1">
                              <div className="flex items-center gap-2">
                                <p className="hover:text-blue-600 transition-colors">{record.familyMemberName || '未知患者'}</p>
                                {record.images && Array.isArray(record.images) && record.images.length > 0 && (
                                  <Badge variant="secondary" className="text-xs">
                                    <ImageIcon className="h-3 w-3 mr-1" />
                                    {record.images.length}张图片
                                  </Badge>
                                )}
                              </div>
                              <p className="text-sm text-gray-600">{record.diagnosis || '无诊断信息'}</p>
                              <p className="text-xs text-gray-500">
                                {record.hospital || '未知医院'} - {record.visitDate ? safeFormatDate(record.visitDate) : '未知日期'}
                              </p>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{record.department || '未知科室'}</Badge>
                              <div className="text-gray-400">
                                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 5l7 7-7 7" />
                                </svg>
                              </div>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  ) : (
                    <div className="text-center py-8">
                      <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-500 mb-4">暂无病例记录</p>
                      <Button onClick={generateMockData} disabled={isGeneratingMock}>
                        <Database className="h-4 w-4 mr-2" />
                        生成测试数据
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Mock Data Controls */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Database className="h-5 w-5" />
                  测试数据管理
                </CardTitle>
                <CardDescription>
                  快速生成测试数据来体验系统功能，或清除所有数据重新开始
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  <Button
                    onClick={generateMockData}
                    disabled={isGeneratingMock}
                    className="flex-1"
                  >
                    {isGeneratingMock ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        生成中...
                      </>
                    ) : (
                      <>
                        <Database className="h-4 w-4 mr-2" />
                        生成测试数据
                      </>
                    )}
                  </Button>
                  <Button
                    onClick={clearAllData}
                    disabled={isClearingData}
                    variant="outline"
                    className="flex-1"
                  >
                    {isClearingData ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        清除中...
                      </>
                    ) : (
                      <>
                        <Trash className="h-4 w-4 mr-2" />
                        清除所有数据
                      </>
                    )}
                  </Button>
                  <Button
                    onClick={refreshAllData}
                    variant="outline"
                    className="flex-1"
                    disabled={loadingFamily || loadingRecords || loadingChat || loadingStats}
                  >
                    {(loadingFamily || loadingRecords || loadingChat || loadingStats) ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        刷新中...
                      </>
                    ) : (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2" />
                        刷新数据
                      </>
                    )}
                  </Button>
                  <Button
                    onClick={testAI}
                    disabled={isTestingSignature}
                    variant="outline"
                    className="flex-1"
                  >
                    {isTestingSignature ? (
                      <>
                        <RefreshCw className="h-4 w-4 mr-2 animate-spin" />
                        测试中...
                      </>
                    ) : (
                      <>
                        <MessageCircle className="h-4 w-4 mr-2" />
                        测试AI服务
                      </>
                    )}
                  </Button>
                </div>
                <div className="mt-4 space-y-4">
                  <div className="text-sm text-gray-600">
                    <p><strong>测试数据包含：</strong></p>
                    <ul className="mt-2 space-y-1">
                      <li>• 4个家庭成员（本人、配偶、子女、父母）</li>
                      <li>• 6条医疗记录（涵盖心血管、妇科、儿科、内分泌等科室）</li>
                      <li>• 3条AI健康咨询记录</li>
                      <li>• 支持图片上传、AI识别和AI分析功能</li>
                    </ul>
                  </div>
                  
                  <div className="text-sm text-blue-600 bg-blue-50 p-3 rounded-lg">
                    <p><strong>🤖 AI图片识别功能:</strong></p>
                    <p className="mt-1">现在使用阿里云通义千问大模型进行图片文字识别，识别准确率更高。点击"测试AI服务"按钮检查API配置。</p>
                    <p className="mt-1 text-xs text-blue-500">
                      确保已正确配置：ALIBABA_CLOUD_API_KEY (DashScope API密钥)
                    </p>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Debug Info */}
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <AlertTriangle className="h-5 w-5 text-yellow-600" />
                  调试信息
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <p><strong>用户ID:</strong> {user.id}</p>
                    <p><strong>访问令牌:</strong> {accessToken ? '已设置' : '未设置'}</p>
                  </div>
                  <div>
                    <p><strong>前端家庭成员数量:</strong> {familyMembers.length}</p>
                    <p><strong>前端医疗记录数量:</strong> {medicalRecords.length}</p>
                    <p><strong>前端AI对话数量:</strong> {chatHistory.length}</p>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-4 text-sm mt-4">
                  <div>
                    <p><strong>统计数据家庭成员:</strong> {stats?.totalFamilyMembers || 0}</p>
                    <p><strong>统计数据医疗记录:</strong> {stats?.totalRecords || 0}</p>
                  </div>
                  <div>
                    <p><strong>近期就诊次数:</strong> {stats?.recentVisits || 0}</p>
                    <p><strong>症状类型数量:</strong> {stats?.commonSymptoms ? Object.keys(stats.commonSymptoms).length : 0}</p>
                  </div>
                </div>
                {(familyError || recordsError || chatError || statsError) && (
                  <div className="mt-4 space-y-2">
                    {familyError && <Alert><AlertDescription>家庭成员加载错误: {familyError}</AlertDescription></Alert>}
                    {recordsError && <Alert><AlertDescription>医疗记录加载错误: {recordsError}</AlertDescription></Alert>}
                    {chatError && <Alert><AlertDescription>AI对话加载错误: {chatError}</AlertDescription></Alert>}
                    {statsError && <Alert><AlertDescription>统计数据加载错误: {statsError}</AlertDescription></Alert>}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {/* Family Members Tab */}
          <TabsContent value="family" className="space-y-6">
            <div className="flex justify-between items-center">
              <h2 className="text-2xl">家庭成员管理</h2>
              <Dialog open={showAddMemberDialog} onOpenChange={setShowAddMemberDialog}>
                <DialogTrigger asChild>
                  <Button>
                    <UserPlus className="h-4 w-4 mr-2" />
                    添加成员
                  </Button>
                </DialogTrigger>
                <DialogContent className="sm:max-w-[425px]">
                  <DialogHeader>
                    <DialogTitle>添加家庭成员</DialogTitle>
                    <DialogDescription>填写家庭成员的基本信息</DialogDescription>
                  </DialogHeader>
                  <form onSubmit={addFamilyMember} className="space-y-4">
                    <div className="space-y-2">
                      <Label htmlFor="member-name">姓名</Label>
                      <Input
                        id="member-name"
                        value={memberForm.name || ''}
                        onChange={(e) => setMemberForm(prev => ({ ...prev, name: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="relationship">关系</Label>
                      <Select value={memberForm.relationship || ''} onValueChange={(value) => setMemberForm(prev => ({ ...prev, relationship: value }))}>
                        <SelectTrigger>
                          <SelectValue placeholder="选择关系" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="本人">本人</SelectItem>
                          <SelectItem value="配偶">配偶</SelectItem>
                          <SelectItem value="子女">子女</SelectItem>
                          <SelectItem value="父母">父母</SelectItem>
                          <SelectItem value="兄弟姐妹">兄弟姐妹</SelectItem>
                          <SelectItem value="其他">其他</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="gender">性别</Label>
                      <Select value={memberForm.gender || ''} onValueChange={(value) => setMemberForm(prev => ({ ...prev, gender: value }))}>
                        <SelectTrigger>
                          <SelectValue placeholder="选择性别" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="男">男</SelectItem>
                          <SelectItem value="女">女</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="dob">出生日期</Label>
                      <Input
                        id="dob"
                        type="date"
                        value={memberForm.dateOfBirth || ''}
                        onChange={(e) => setMemberForm(prev => ({ ...prev, dateOfBirth: e.target.value }))}
                        required
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="blood-type">血型（可选）</Label>
                      <Select value={memberForm.bloodType || ''} onValueChange={(value) => setMemberForm(prev => ({ ...prev, bloodType: value }))}>
                        <SelectTrigger>
                          <SelectValue placeholder="选择血型" />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="A">A型</SelectItem>
                          <SelectItem value="B">B型</SelectItem>
                          <SelectItem value="AB">AB型</SelectItem>
                          <SelectItem value="O">O型</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="allergies">过敏史（可选）</Label>
                      <Textarea
                        id="allergies"
                        value={memberForm.allergies || ''}
                        onChange={(e) => setMemberForm(prev => ({ ...prev, allergies: e.target.value }))}
                        placeholder="如：青霉素过敏、花粉过敏等"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="chronic">慢性病史（可选）</Label>
                      <Textarea
                        id="chronic"
                        value={memberForm.chronicConditions || ''}
                        onChange={(e) => setMemberForm(prev => ({ ...prev, chronicConditions: e.target.value }))}
                        placeholder="如：高血压、糖尿病等"
                      />
                    </div>
                    <div className="flex justify-end gap-2">
                      <Button type="button" variant="outline" onClick={() => setShowAddMemberDialog(false)}>
                        取消
                      </Button>
                      <Button type="submit">添加</Button>
                    </div>
                  </form>
                </DialogContent>
              </Dialog>
            </div>

            {loadingFamily ? (
              <div className="text-center py-12">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                <p className="text-gray-500">加载家庭成员中...</p>
              </div>
            ) : familyError ? (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  加载家庭成员失败: {familyError}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadFamilyMembers}
                    className="ml-2"
                  >
                    重试
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {familyMembers.map((member) => {
                  if (!isValidFamilyMember(member)) return null
                  return (
                    <Card key={member.id}>
                      <CardHeader>
                        <CardTitle className="flex items-center gap-2">
                          <User className="h-5 w-5" />
                          {member.name}
                        </CardTitle>
                        <CardDescription>{member.relationship} · {member.gender}</CardDescription>
                      </CardHeader>
                      <CardContent className="space-y-2">
                        <p className="text-sm"><strong>出生日期：</strong>{member.dateOfBirth ? safeFormatDate(member.dateOfBirth) : '未知'}</p>
                        {member.bloodType && <p className="text-sm"><strong>血型：</strong>{member.bloodType}型</p>}
                        {member.allergies && <p className="text-sm"><strong>过敏史：</strong>{member.allergies}</p>}
                        {member.chronicConditions && <p className="text-sm"><strong>慢性病：</strong>{member.chronicConditions}</p>}
                      </CardContent>
                    </Card>
                  )
                })}
              </div>
            )}

            {!loadingFamily && !familyError && familyMembers.length === 0 && (
              <Card>
                <CardContent className="text-center py-12">
                  <Users className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-gray-500 mb-4">还没有添加家庭成员</p>
                  <div className="space-y-2">
                    <Button onClick={() => setShowAddMemberDialog(true)}>
                      <UserPlus className="h-4 w-4 mr-2" />
                      添加第一个成员
                    </Button>
                    <p className="text-sm text-gray-400">或者</p>
                    <Button variant="outline" onClick={generateMockData} disabled={isGeneratingMock}>
                      <Database className="h-4 w-4 mr-2" />
                      生成测试数据
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* Medical Records Tab */}
          <TabsContent value="records" className="space-y-6">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
              <h2 className="text-2xl">病例记录管理</h2>
              <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                <div className="flex gap-2">
                  <div className="relative">
                    <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Input
                      placeholder="搜索症状、诊断、医院..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="pl-8 w-full sm:w-64"
                    />
                  </div>
                  <Select value={selectedMemberFilter} onValueChange={setSelectedMemberFilter}>
                    <SelectTrigger className="w-full sm:w-40">
                      <SelectValue placeholder="筛选成员" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">所有成员</SelectItem>
                      {familyMembers.filter(isValidFamilyMember).map((member) => (
                        <SelectItem key={member.id} value={member.id}>
                          {member.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Dialog open={showAddRecordDialog} onOpenChange={setShowAddRecordDialog}>
                  <DialogTrigger asChild>
                    <Button 
                      disabled={familyMembers.length === 0}
                      onClick={() => {
                        console.log('添加记录按钮被点击')
                        console.log('家庭成员数量:', familyMembers.length)
                        console.log('按钮是否被禁用:', familyMembers.length === 0)
                        if (familyMembers.length > 0) {
                          console.log('准备打开添加记录对话框')
                          // Reset form state when opening dialog
                          setRecordForm({})
                          setSelectedDate(new Date())
                          setSelectedFollowUpDate(undefined)
                          setShowAddRecordDialog(true)
                        } else {
                          console.log('按钮被禁用，无法添加记录')
                          toast.error('请先添加家庭成员才能创建病例记录')
                        }
                      }}
                    >
                      <Plus className="h-4 w-4 mr-2" />
                      添加记录
                    </Button>
                  </DialogTrigger>
                  <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>添加病例记录</DialogTitle>
                      <DialogDescription>
                        记录就诊详细信息，支持上传处方单、检查报告等图片
                        <br />
                        <span className="text-xs text-gray-500">
                          调试: 对话框已成功打开，家庭成员数量: {familyMembers.length}
                        </span>
                      </DialogDescription>
                    </DialogHeader>
                    <form onSubmit={addMedicalRecord} className="space-y-6">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="family-member">患者</Label>
                          <Select value={recordForm.familyMemberId || ''} onValueChange={(value) => setRecordForm(prev => ({ ...prev, familyMemberId: value }))}>
                            <SelectTrigger>
                              <SelectValue placeholder="选择家庭成员" />
                            </SelectTrigger>
                            <SelectContent>
                              {familyMembers.filter(isValidFamilyMember).map((member) => (
                                <SelectItem key={member.id} value={member.id}>
                                  {member.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>就诊日期</Label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-start text-left",
                                  !selectedDate && "text-muted-foreground"
                                )}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {selectedDate ? safeFormatDate(selectedDate) : "选择日期"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={selectedDate}
                                onSelect={(date) => date && setSelectedDate(date)}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      {/* Image Upload Section */}
                      <div className="space-y-4">
                        <Separator />
                        {accessToken && (
                          <ImageUpload
                            accessToken={accessToken}
                            onImageAnalyzed={handleImageAnalyzed}
                            onImagesChange={handleImagesChange}
                            maxImages={3}
                          />
                        )}
                        <Separator />
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="hospital">医院</Label>
                          <Input
                            id="hospital"
                            value={recordForm.hospital || ''}
                            onChange={(e) => setRecordForm(prev => ({ ...prev, hospital: e.target.value }))}
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="department">科室</Label>
                          <Input
                            id="department"
                            value={recordForm.department || ''}
                            onChange={(e) => setRecordForm(prev => ({ ...prev, department: e.target.value }))}
                            required
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="doctor">医生</Label>
                        <Input
                          id="doctor"
                          value={recordForm.doctor || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, doctor: e.target.value }))}
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="symptoms">症状</Label>
                        <Textarea
                          id="symptoms"
                          value={recordForm.symptoms || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, symptoms: e.target.value }))}
                          placeholder="描述主要症状..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="diagnosis">诊断</Label>
                        <Textarea
                          id="diagnosis"
                          value={recordForm.diagnosis || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, diagnosis: e.target.value }))}
                          placeholder="医生的诊断结果..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="prescription">处方/用药</Label>
                        <Textarea
                          id="prescription"
                          value={recordForm.prescription || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, prescription: e.target.value }))}
                          placeholder="开具的药物和用药说明..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="notes">备注（可选）</Label>
                        <Textarea
                          id="notes"
                          value={recordForm.notes || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, notes: e.target.value }))}
                          placeholder="其他注意事项..."
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label>复诊日期（可选）</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left",
                                !selectedFollowUpDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {selectedFollowUpDate ? safeFormatDate(selectedFollowUpDate) : "选择复诊日期"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={selectedFollowUpDate}
                              onSelect={setSelectedFollowUpDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => setShowAddRecordDialog(false)}>
                          取消
                        </Button>
                        <Button type="submit">添加记录</Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>

                {/* Edit Record Dialog */}
                <Dialog open={showEditRecordDialog} onOpenChange={(open) => {
                  setShowEditRecordDialog(open)
                  if (!open) {
                    setEditingRecord(null)
                    setRecordForm({})
                    setSelectedDate(new Date())
                    setSelectedFollowUpDate(undefined)
                  }
                }}>
                  <DialogContent className="sm:max-w-[800px] max-h-[90vh] overflow-y-auto">
                    <DialogHeader>
                      <DialogTitle>编辑病例记录</DialogTitle>
                      <DialogDescription>修改就诊详细信息</DialogDescription>
                    </DialogHeader>
                    <form onSubmit={updateMedicalRecord} className="space-y-6">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="edit-family-member">患者</Label>
                          <Select value={recordForm.familyMemberId || ''} onValueChange={(value) => setRecordForm(prev => ({ ...prev, familyMemberId: value }))}>
                            <SelectTrigger>
                              <SelectValue placeholder="选择家庭成员" />
                            </SelectTrigger>
                            <SelectContent>
                              {familyMembers.filter(isValidFamilyMember).map((member) => (
                                <SelectItem key={member.id} value={member.id}>
                                  {member.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>就诊日期</Label>
                          <Popover>
                            <PopoverTrigger asChild>
                              <Button
                                variant="outline"
                                className={cn(
                                  "w-full justify-start text-left",
                                  !selectedDate && "text-muted-foreground"
                                )}
                              >
                                <CalendarIcon className="mr-2 h-4 w-4" />
                                {selectedDate ? safeFormatDate(selectedDate) : "选择日期"}
                              </Button>
                            </PopoverTrigger>
                            <PopoverContent className="w-auto p-0">
                              <Calendar
                                mode="single"
                                selected={selectedDate}
                                onSelect={(date) => date && setSelectedDate(date)}
                                initialFocus
                              />
                            </PopoverContent>
                          </Popover>
                        </div>
                      </div>

                      {/* Image Upload Section for Edit */}
                      <div className="space-y-4">
                        <Separator />
                        {accessToken && (
                          <ImageUpload
                            accessToken={accessToken}
                            onImageAnalyzed={handleImageAnalyzed}
                            onImagesChange={handleImagesChange}
                            maxImages={3}
                            initialImages={recordForm.images || []}
                          />
                        )}
                        <Separator />
                      </div>
                      
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-2">
                          <Label htmlFor="edit-hospital">医院</Label>
                          <Input
                            id="edit-hospital"
                            value={recordForm.hospital || ''}
                            onChange={(e) => setRecordForm(prev => ({ ...prev, hospital: e.target.value }))}
                            required
                          />
                        </div>
                        <div className="space-y-2">
                          <Label htmlFor="edit-department">科室</Label>
                          <Input
                            id="edit-department"
                            value={recordForm.department || ''}
                            onChange={(e) => setRecordForm(prev => ({ ...prev, department: e.target.value }))}
                            required
                          />
                        </div>
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="edit-doctor">医生</Label>
                        <Input
                          id="edit-doctor"
                          value={recordForm.doctor || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, doctor: e.target.value }))}
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="edit-symptoms">症状</Label>
                        <Textarea
                          id="edit-symptoms"
                          value={recordForm.symptoms || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, symptoms: e.target.value }))}
                          placeholder="描述主要症状..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="edit-diagnosis">诊断</Label>
                        <Textarea
                          id="edit-diagnosis"
                          value={recordForm.diagnosis || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, diagnosis: e.target.value }))}
                          placeholder="医生的诊断结果..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="edit-prescription">处方/用药</Label>
                        <Textarea
                          id="edit-prescription"
                          value={recordForm.prescription || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, prescription: e.target.value }))}
                          placeholder="开具的药物和用药说明..."
                          required
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label htmlFor="edit-notes">备注（可选）</Label>
                        <Textarea
                          id="edit-notes"
                          value={recordForm.notes || ''}
                          onChange={(e) => setRecordForm(prev => ({ ...prev, notes: e.target.value }))}
                          placeholder="其他注意事项..."
                        />
                      </div>
                      
                      <div className="space-y-2">
                        <Label>复诊日期（可选）</Label>
                        <Popover>
                          <PopoverTrigger asChild>
                            <Button
                              variant="outline"
                              className={cn(
                                "w-full justify-start text-left",
                                !selectedFollowUpDate && "text-muted-foreground"
                              )}
                            >
                              <CalendarIcon className="mr-2 h-4 w-4" />
                              {selectedFollowUpDate ? safeFormatDate(selectedFollowUpDate) : "选择复诊日期"}
                            </Button>
                          </PopoverTrigger>
                          <PopoverContent className="w-auto p-0">
                            <Calendar
                              mode="single"
                              selected={selectedFollowUpDate}
                              onSelect={setSelectedFollowUpDate}
                              initialFocus
                            />
                          </PopoverContent>
                        </Popover>
                      </div>
                      
                      <div className="flex justify-end gap-2">
                        <Button type="button" variant="outline" onClick={() => {
                          setShowEditRecordDialog(false)
                          setEditingRecord(null)
                          setRecordForm({})
                          setSelectedDate(new Date())
                          setSelectedFollowUpDate(undefined)
                        }}>
                          取消
                        </Button>
                        <Button type="submit" disabled={isUpdatingRecord}>
                          {isUpdatingRecord ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                              更新中...
                            </>
                          ) : (
                            '保存更改'
                          )}
                        </Button>
                      </div>
                    </form>
                  </DialogContent>
                </Dialog>
              </div>
            </div>

            {familyMembers.length === 0 && !loadingFamily && (
              <Alert>
                <AlertDescription>
                  请先添加家庭成员才能创建病例记录。当前家庭成员数量：{familyMembers.length}
                  <br />
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveTab('family')}
                    className="mt-2 mr-2"
                  >
                    去添加家庭成员
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={generateMockData}
                    disabled={isGeneratingMock}
                    className="mt-2"
                  >
                    生成测试数据
                  </Button>
                </AlertDescription>
              </Alert>
            )}

            {/* 调试信息 */}
            <Card className="border-orange-200 bg-orange-50">
              <CardHeader>
                <CardTitle className="text-orange-800 text-sm">调试信息</CardTitle>
              </CardHeader>
              <CardContent className="text-sm">
                <div className="grid grid-cols-2 gap-4 text-orange-700">
                  <div>
                    <p><strong>家庭成员数量:</strong> {familyMembers.length}</p>
                    <p><strong>是否正在加载家庭成员:</strong> {loadingFamily ? '是' : '否'}</p>
                    <p><strong>家庭成员加载错误:</strong> {familyError || '无'}</p>
                  </div>
                  <div>
                    <p><strong>添加记录对话框状态:</strong> {showAddRecordDialog ? '打开' : '关闭'}</p>
                    <p><strong>按钮是否应该被禁用:</strong> {familyMembers.length === 0 ? '是' : '否'}</p>
                    <p><strong>当前用户:</strong> {user?.name || '未知'}</p>
                  </div>
                </div>
                <div className="mt-2">
                  <p><strong>家庭成员列表:</strong></p>
                  <ul className="list-disc list-inside ml-2">
                    {familyMembers.map((member, index) => (
                      <li key={member.id}>{index + 1}. {member.name} ({member.relationship})</li>
                    ))}
                    {familyMembers.length === 0 && <li>无家庭成员</li>}
                  </ul>
                </div>
                <div className="mt-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      console.log('=== 手动尝试打开添加记录对话框 ===')
                      console.log('当前状态:', {
                        familyMembersCount: familyMembers.length,
                        showAddRecordDialog,
                        loadingFamily,
                        familyError
                      })
                      setShowAddRecordDialog(true)
                      console.log('对话框状态已设置为打开')
                    }}
                  >
                    手动打开添加记录对话框 (调试用)
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      console.log('=== 强制重载家庭成员数据 ===')
                      loadFamilyMembers()
                    }}
                    disabled={loadingFamily}
                    className="ml-2"
                  >
                    {loadingFamily ? '重载中...' : '重载家庭成员'}
                  </Button>
                </div>
              </CardContent>
            </Card>

            {loadingRecords ? (
              <div className="text-center py-12">
                <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                <p className="text-gray-500">加载病例记录中...</p>
              </div>
            ) : recordsError ? (
              <Alert>
                <AlertTriangle className="h-4 w-4" />
                <AlertDescription>
                  加载病例记录失败: {recordsError}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={loadMedicalRecords}
                    className="ml-2"
                  >
                    重试
                  </Button>
                </AlertDescription>
              </Alert>
            ) : (
              <div className="space-y-4">
                {filteredRecords.length > 0 ? (
                  filteredRecords.map((record) => {
                    if (!isValidMedicalRecord(record)) return null
                    
                    return (
                      <Card key={record.id}>
                        <CardHeader>
                          <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                            <div>
                              <CardTitle className="flex items-center gap-2">
                                <FileText className="h-5 w-5" />
                                {record.familyMemberName}
                                {record.images && Array.isArray(record.images) && record.images.length > 0 && (
                                  <Badge variant="secondary" className="ml-2">
                                    <ImageIcon className="h-3 w-3 mr-1" />
                                    {record.images.length}张图片
                                  </Badge>
                                )}
                              </CardTitle>
                              <CardDescription>
                                {record.visitDate ? safeFormatDate(record.visitDate) : '未知日期'} · {record.hospital} · {record.department}
                              </CardDescription>
                            </div>
                            <div className="flex items-center gap-2">
                              <Badge variant="outline">{record.doctor}</Badge>
                              {accessToken && (
                                <MedicalRecordAIAssistant
                                  record={record}
                                  accessToken={accessToken}
                                  trigger={
                                    <Button variant="outline" size="sm">
                                      <Bot className="h-4 w-4 mr-1" />
                                      AI助手
                                    </Button>
                                  }
                                />
                              )}
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => editMedicalRecord(record)}
                              >
                                <Edit className="h-4 w-4" />
                              </Button>
                            </div>
                          </div>
                        </CardHeader>
                        <CardContent className="space-y-4">
                          {/* Images Display */}
                          {record.images && Array.isArray(record.images) && record.images.length > 0 && recordImages[record.id] && (
                            <>
                              <div>
                                <strong className="text-sm flex items-center gap-1">
                                  <ImageIcon className="h-4 w-4" />
                                  相关图片：
                                </strong>
                                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 mt-2">
                                  {recordImages[record.id].map((image) => (
                                    <div key={image.id} className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                                      <img
                                        src={image.url}
                                        alt={image.name}
                                        className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-opacity"
                                        onClick={() => window.open(image.url, '_blank')}
                                      />
                                    </div>
                                  ))}
                                </div>
                              </div>
                              <Separator />
                            </>
                          )}
                          
                          <div>
                            <strong className="text-sm">症状：</strong>
                            <p className="text-sm text-gray-700 mt-1">{record.symptoms}</p>
                          </div>
                          <Separator />
                          <div>
                            <strong className="text-sm">诊断：</strong>
                            <p className="text-sm text-gray-700 mt-1">{record.diagnosis}</p>
                          </div>
                          <Separator />
                          <div>
                            <strong className="text-sm flex items-center gap-1">
                              <Pill className="h-4 w-4" />
                              处方/用药：
                            </strong>
                            <p className="text-sm text-gray-700 mt-1">{record.prescription}</p>
                          </div>
                          {record.notes && (
                            <>
                              <Separator />
                              <div>
                                <strong className="text-sm">备注：</strong>
                                <p className="text-sm text-gray-700 mt-1">{record.notes}</p>
                              </div>
                            </>
                          )}
                          {record.followUpDate && (
                            <>
                              <Separator />
                              <div className="flex items-center gap-2 text-sm">
                                <Clock className="h-4 w-4 text-blue-600" />
                                <strong>复诊日期：</strong>
                                <span className="text-blue-600">{safeFormatDate(record.followUpDate)}</span>
                              </div>
                            </>
                          )}
                        </CardContent>
                      </Card>
                    )
                  })
                ) : searchTerm || selectedMemberFilter !== 'all' ? (
                  <Card>
                    <CardContent className="text-center py-12">
                      <Search className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-500">没有找到匹配的病例记录</p>
                    </CardContent>
                  </Card>
                ) : (
                  <Card>
                    <CardContent className="text-center py-12">
                      <FileText className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                      <p className="text-gray-500 mb-4">还没有病例记录</p>
                      <div className="space-y-2">
                        {familyMembers.length > 0 && (
                          <Button onClick={() => setShowAddRecordDialog(true)}>
                            <Plus className="h-4 w-4 mr-2" />
                            添加第一条记录
                          </Button>
                        )}
                        {familyMembers.length === 0 && (
                          <div className="space-y-2">
                            <p className="text-sm text-gray-400">需要先添加家庭成员</p>
                            <Button variant="outline" onClick={generateMockData} disabled={isGeneratingMock}>
                              <Database className="h-4 w-4 mr-2" />
                              生成测试数据
                            </Button>
                          </div>
                        )}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </div>
            )}
          </TabsContent>

          {/* AI Assistant Tab */}
          <TabsContent value="ai" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <MessageCircle className="h-5 w-5" />
                  AI健康助手
                </CardTitle>
                <CardDescription>
                  咨询药品信息、诊断说明等健康问题。注意：AI建议仅供参考，具体治疗请咨询专业医生。
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={askAI} className="flex gap-2 mb-6">
                  <Input
                    value={currentQuestion}
                    onChange={(e) => setCurrentQuestion(e.target.value)}
                    placeholder="请输入您的健康问题..."
                    disabled={isAsking}
                    className="flex-1"
                  />
                  <Button type="submit" disabled={isAsking || !currentQuestion.trim()}>
                    {isAsking ? '正在思考...' : '询问'}
                  </Button>
                </form>

                {loadingChat ? (
                  <div className="text-center py-8">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                    <p className="text-gray-500">加载对话记录中...</p>
                  </div>
                ) : chatError ? (
                  <Alert>
                    <AlertTriangle className="h-4 w-4" />
                    <AlertDescription>
                      加载对话记录失败: {chatError}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={loadChatHistory}
                        className="ml-2"
                      >
                        重试
                      </Button>
                    </AlertDescription>
                  </Alert>
                ) : (
                  <div className="space-y-4 max-h-96 overflow-y-auto">
                    {chatHistory.length > 0 ? (
                      chatHistory.map((chat) => {
                        if (!isValidChatMessage(chat)) return null
                        
                        return (
                          <div key={chat.id} className="space-y-2">
                            <div className="bg-blue-50 p-3 rounded-lg">
                              <p className="text-sm text-blue-900 mb-1">您的问题：</p>
                              <p className="text-sm text-blue-800">{chat.question}</p>
                            </div>
                            <div className="bg-green-50 p-3 rounded-lg">
                              <p className="text-sm text-green-900 mb-1">AI助手回答：</p>
                              <p className="text-sm text-green-800 whitespace-pre-wrap">{chat.answer}</p>
                            </div>
                            <p className="text-xs text-gray-500 text-right">
                              {chat.timestamp ? safeFormatDateTime(chat.timestamp) : '未知时间'}
                            </p>
                            <Separator />
                          </div>
                        )
                      })
                    ) : (
                      <div className="text-center py-8">
                        <MessageCircle className="h-12 w-12 text-gray-400 mx-auto mb-4" />
                        <p className="text-gray-500 mb-4">还没有对话记录</p>
                        <p className="text-sm text-gray-400 mb-4">
                          您可以询问：药物副作用、症状可能原因、用药注意事项等
                        </p>
                        <Button variant="outline" onClick={generateMockData} disabled={isGeneratingMock}>
                          <Database className="h-4 w-4 mr-2" />
                          生成测试数据
                        </Button>
                      </div>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>

        {/* Recent Record Detail Dialog */}
        <Dialog open={!!selectedRecentRecord} onOpenChange={(open) => !open && setSelectedRecentRecord(null)}>
          <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <FileText className="h-5 w-5" />
                病例记录详情
              </DialogTitle>
              <DialogDescription>
                {selectedRecentRecord && `${selectedRecentRecord.familyMemberName}的就诊记录详情`}
              </DialogDescription>
            </DialogHeader>
            
            {selectedRecentRecord && (
              <div className="space-y-6">
                {/* Basic Information */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 p-4 bg-blue-50 rounded-lg">
                  <div>
                    <p className="text-sm text-blue-900 mb-1">患者姓名</p>
                    <p className="font-medium text-blue-800">{selectedRecentRecord.familyMemberName}</p>
                  </div>
                  <div>
                    <p className="text-sm text-blue-900 mb-1">就诊日期</p>
                    <p className="font-medium text-blue-800">
                      {selectedRecentRecord.visitDate ? safeFormatDate(selectedRecentRecord.visitDate) : '未知日期'}
                    </p>
                  </div>
                  <div>
                    <p className="text-sm text-blue-900 mb-1">就诊医院</p>
                    <p className="font-medium text-blue-800">{selectedRecentRecord.hospital}</p>
                  </div>
                  <div>
                    <p className="text-sm text-blue-900 mb-1">科室医生</p>
                    <p className="font-medium text-blue-800">{selectedRecentRecord.department} · {selectedRecentRecord.doctor}</p>
                  </div>
                </div>

                {/* Images Display */}
                {selectedRecentRecord.images && Array.isArray(selectedRecentRecord.images) && selectedRecentRecord.images.length > 0 && recordImages[selectedRecentRecord.id] && (
                  <>
                    <div>
                      <div className="flex items-center gap-2 mb-3">
                        <ImageIcon className="h-5 w-5 text-gray-600" />
                        <h4 className="font-medium">相关图片</h4>
                        <Badge variant="secondary">{recordImages[selectedRecentRecord.id].length}张</Badge>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {recordImages[selectedRecentRecord.id].map((image) => (
                          <div key={image.id} className="aspect-square bg-gray-100 rounded-lg overflow-hidden">
                            <img
                              src={image.url}
                              alt={image.name}
                              className="w-full h-full object-cover cursor-pointer hover:opacity-80 transition-opacity"
                              onClick={() => window.open(image.url, '_blank')}
                            />
                          </div>
                        ))}
                      </div>
                    </div>
                    <Separator />
                  </>
                )}

                {/* Medical Details */}
                <div className="space-y-4">
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <ScanText className="h-4 w-4 text-gray-500" />
                      <span className="font-medium">主要症状</span>
                    </div>
                    <p className="text-gray-700 pl-6">{selectedRecentRecord.symptoms}</p>
                  </div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Stethoscope className="h-4 w-4 text-gray-500" />
                      <span className="font-medium">诊断结果</span>
                    </div>
                    <p className="text-gray-700 pl-6">{selectedRecentRecord.diagnosis}</p>
                  </div>
                  
                  <div>
                    <div className="flex items-center gap-2 mb-2">
                      <Pill className="h-4 w-4 text-gray-500" />
                      <span className="font-medium">处方用药</span>
                    </div>
                    <p className="text-gray-700 pl-6">{selectedRecentRecord.prescription}</p>
                  </div>
                  
                  {selectedRecentRecord.notes && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-gray-500" />
                        <span className="font-medium">备注说明</span>
                      </div>
                      <p className="text-gray-700 pl-6">{selectedRecentRecord.notes}</p>
                    </div>
                  )}
                  
                  {selectedRecentRecord.followUpDate && (
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Clock className="h-4 w-4 text-blue-600" />
                        <span className="font-medium">复诊日期</span>
                      </div>
                      <p className="text-blue-600 pl-6 font-medium">
                        {safeFormatDate(selectedRecentRecord.followUpDate)}
                      </p>
                    </div>
                  )}
                </div>

                {/* Action Buttons */}
                <div className="flex justify-end gap-2 pt-4 border-t">
                  <Button
                    variant="outline"
                    onClick={() => {
                      setSelectedRecentRecord(null)
                      editMedicalRecord(selectedRecentRecord)
                    }}
                  >
                    <Edit className="h-4 w-4 mr-2" />
                    编辑记录
                  </Button>
                  {accessToken && (
                    <MedicalRecordAIAssistant
                      record={selectedRecentRecord}
                      accessToken={accessToken}
                      trigger={
                        <Button>
                          <Bot className="h-4 w-4 mr-2" />
                          AI助手咨询
                        </Button>
                      }
                    />
                  )}
                </div>
              </div>
            )}
          </DialogContent>
        </Dialog>
      </main>
    </div>
  )
}