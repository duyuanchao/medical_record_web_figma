import React, { useState, useMemo } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Button } from './ui/button'
import { Badge } from './ui/badge'
import { Separator } from './ui/separator'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { 
  CalendarIcon, 
  ChevronLeft, 
  ChevronRight, 
  Clock,
  Stethoscope,
  User,
  MapPin,
  FileText,
  Pill,
  Grid3X3,
  Calendar as CalendarViewIcon
} from 'lucide-react'
import { cn } from '../lib/utils'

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
  images?: string[]
}

interface MedicalHistoryCalendarProps {
  records: MedicalRecord[]
  isLoading?: boolean
}

type ViewMode = 'month' | 'year'

// 格式化日期工具函数
const formatDate = (date: Date): string => {
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).replace(/\//g, '-')
}

const formatDisplayDate = (dateString: string): string => {
  try {
    const date = new Date(dateString)
    return date.toLocaleDateString('zh-CN', {
      year: 'numeric',
      month: 'long',
      day: 'numeric'
    })
  } catch (error) {
    return dateString
  }
}

const formatMonthYear = (date: Date): string => {
  return date.toLocaleDateString('zh-CN', {
    year: 'numeric',
    month: 'long'
  })
}

const formatYear = (date: Date): string => {
  return date.getFullYear().toString() + '年'
}

const formatShortMonth = (date: Date): string => {
  return date.toLocaleDateString('zh-CN', { month: 'long' })
}

// 获取月份的所有日期
const getDaysInMonth = (date: Date): Date[] => {
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const daysInMonth = lastDay.getDate()
  
  // 获取第一天是星期几（0=星期日）
  const firstDayOfWeek = firstDay.getDay()
  
  const days: Date[] = []
  
  // 添加上个月的日期以填充第一周
  for (let i = firstDayOfWeek - 1; i >= 0; i--) {
    days.push(new Date(year, month, -i))
  }
  
  // 添加本月的所有日期
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(new Date(year, month, i))
  }
  
  // 添加下个月的日期以填充最后一周（确保总是6周）
  const totalCells = 42 // 6周 x 7天
  const remainingDays = totalCells - days.length
  for (let i = 1; i <= remainingDays; i++) {
    days.push(new Date(year, month + 1, i))
  }
  
  return days
}

// 获取年份的所有月份
const getMonthsInYear = (year: number): Date[] => {
  const months: Date[] = []
  for (let i = 0; i < 12; i++) {
    months.push(new Date(year, i, 1))
  }
  return months
}

// 获取月份的紧凑日期视图（用于年视图）
const getCompactDaysInMonth = (date: Date): Date[] => {
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const daysInMonth = lastDay.getDate()
  const firstDayOfWeek = firstDay.getDay()
  
  const days: Date[] = []
  
  // 添加前面的空白日期
  for (let i = 0; i < firstDayOfWeek; i++) {
    days.push(new Date(year, month, 1 - firstDayOfWeek + i))
  }
  
  // 添加本月日期
  for (let i = 1; i <= daysInMonth; i++) {
    days.push(new Date(year, month, i))
  }
  
  // 补齐到6周
  while (days.length < 42) {
    days.push(new Date(year, month + 1, days.length - firstDayOfWeek - daysInMonth + 1))
  }
  
  return days
}

export default function MedicalHistoryCalendar({ records, isLoading = false }: MedicalHistoryCalendarProps) {
  const [currentDate, setCurrentDate] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<ViewMode>('month')
  
  // 按日期分组的医疗记录
  const recordsByDate = useMemo(() => {
    const grouped: Record<string, MedicalRecord[]> = {}
    
    records.forEach(record => {
      if (record.visitDate) {
        const dateKey = record.visitDate
        if (!grouped[dateKey]) {
          grouped[dateKey] = []
        }
        grouped[dateKey].push(record)
      }
    })
    
    return grouped
  }, [records])
  
  // 获取当前月份的日期
  const daysInMonth = useMemo(() => getDaysInMonth(currentDate), [currentDate])
  
  // 获取当前年份的月份
  const monthsInYear = useMemo(() => getMonthsInYear(currentDate.getFullYear()), [currentDate])
  
  // 导航函数
  const goToPrevious = () => {
    if (viewMode === 'month') {
      setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() - 1, 1))
    } else {
      setCurrentDate(prev => new Date(prev.getFullYear() - 1, prev.getMonth(), 1))
    }
  }
  
  const goToNext = () => {
    if (viewMode === 'month') {
      setCurrentDate(prev => new Date(prev.getFullYear(), prev.getMonth() + 1, 1))
    } else {
      setCurrentDate(prev => new Date(prev.getFullYear() + 1, prev.getMonth(), 1))
    }
  }
  
  const goToToday = () => {
    const today = new Date()
    setCurrentDate(today)
    if (viewMode === 'year') {
      setViewMode('month')
    }
  }
  
  // 获取今天的日期字符串
  const today = formatDate(new Date())
  
  // 检查日期是否有记录
  const hasRecords = (date: Date): boolean => {
    const dateKey = formatDate(date)
    return !!recordsByDate[dateKey] && recordsByDate[dateKey].length > 0
  }
  
  // 获取日期的记录数量
  const getRecordCount = (date: Date): number => {
    const dateKey = formatDate(date)
    return recordsByDate[dateKey]?.length || 0
  }
  
  // 检查月份是否有记录
  const monthHasRecords = (monthDate: Date): boolean => {
    const year = monthDate.getFullYear()
    const month = monthDate.getMonth()
    
    return Object.keys(recordsByDate).some(dateKey => {
      try {
        const recordDate = new Date(dateKey)
        return recordDate.getFullYear() === year && recordDate.getMonth() === month
      } catch {
        return false
      }
    })
  }
  
  // 获取月份的记录数量
  const getMonthRecordCount = (monthDate: Date): number => {
    const year = monthDate.getFullYear()
    const month = monthDate.getMonth()
    
    return Object.entries(recordsByDate).reduce((count, [dateKey, records]) => {
      try {
        const recordDate = new Date(dateKey)
        if (recordDate.getFullYear() === year && recordDate.getMonth() === month) {
          return count + records.length
        }
      } catch {
        // 忽略无效日期
      }
      return count
    }, 0)
  }
  
  // 获取选中日期的记录
  const selectedDateRecords = selectedDate ? recordsByDate[selectedDate] || [] : []
  
  // 切换到指定月份
  const switchToMonth = (monthDate: Date) => {
    setCurrentDate(monthDate)
    setViewMode('month')
  }
  
  if (isLoading) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarIcon className="h-5 w-5" />
            医疗历史日历
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="flex items-center justify-center py-12">
            <div className="text-center">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
              <p className="text-gray-500">加载历史记录中...</p>
            </div>
          </div>
        </CardContent>
      </Card>
    )
  }
  
  return (
    <Card>
      <CardHeader>
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5" />
              医疗历史日历
            </CardTitle>
            <CardDescription>
              查看家庭成员的历史就诊记录 · 共{records.length}条记录
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button 
              variant={viewMode === 'month' ? 'default' : 'outline'} 
              size="sm"
              onClick={() => setViewMode('month')}
            >
              <CalendarViewIcon className="h-4 w-4 mr-1" />
              月
            </Button>
            <Button 
              variant={viewMode === 'year' ? 'default' : 'outline'} 
              size="sm"
              onClick={() => setViewMode('year')}
            >
              <Grid3X3 className="h-4 w-4 mr-1" />
              年
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* 导航头部 */}
        <div className="flex items-center justify-between">
          <Button variant="ghost" size="sm" onClick={goToPrevious}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          <div className="flex items-center gap-4">
            <h3 className="text-lg font-medium">
              {viewMode === 'month' ? formatMonthYear(currentDate) : formatYear(currentDate)}
            </h3>
            <Button variant="outline" size="sm" onClick={goToToday}>
              今天
            </Button>
          </div>
          
          <Button variant="ghost" size="sm" onClick={goToNext}>
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
        
        {viewMode === 'month' ? (
          /* 月视图 */
          <>
            {/* 星期标题 */}
            <div className="grid grid-cols-7 gap-1 mb-2">
              {['日', '一', '二', '三', '四', '五', '六'].map(day => (
                <div key={day} className="p-2 text-center text-sm font-medium text-gray-500">
                  {day}
                </div>
              ))}
            </div>
            
            {/* 日历格子 */}
            <div className="grid grid-cols-7 gap-1">
              {daysInMonth.map((date, index) => {
                const dateKey = formatDate(date)
                const isCurrentMonth = date.getMonth() === currentDate.getMonth()
                const isToday = dateKey === today
                const hasRecord = hasRecords(date)
                const recordCount = getRecordCount(date)
                
                return (
                  <Button
                    key={index}
                    variant="ghost"
                    className={cn(
                      "h-12 p-1 relative hover:bg-gray-100 transition-colors",
                      !isCurrentMonth && "text-gray-400",
                      isToday && "bg-blue-100 text-blue-900 hover:bg-blue-200",
                      hasRecord && isCurrentMonth && "border-2 border-green-200 bg-green-50 hover:bg-green-100"
                    )}
                    onClick={() => hasRecord && setSelectedDate(dateKey)}
                    disabled={!hasRecord}
                  >
                    <div className="w-full h-full flex flex-col items-center justify-center">
                      <span className="text-sm">{date.getDate()}</span>
                      {hasRecord && (
                        <div className="absolute bottom-0 right-0 bg-green-500 text-white text-xs rounded-full w-4 h-4 flex items-center justify-center">
                          {recordCount}
                        </div>
                      )}
                    </div>
                  </Button>
                )
              })}
            </div>
          </>
        ) : (
          /* 年视图 */
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {monthsInYear.map((monthDate, monthIndex) => {
              const monthHasData = monthHasRecords(monthDate)
              const monthRecordCount = getMonthRecordCount(monthDate)
              const isCurrentMonth = monthDate.getMonth() === new Date().getMonth() && 
                                   monthDate.getFullYear() === new Date().getFullYear()
              const compactDays = getCompactDaysInMonth(monthDate)
              
              return (
                <div key={monthIndex} className="space-y-2">
                  {/* 月份标题 */}
                  <div className="flex items-center justify-between">
                    <h4 className={cn(
                      "text-sm font-medium cursor-pointer hover:text-blue-600 transition-colors",
                      isCurrentMonth && "text-blue-600"
                    )}
                    onClick={() => switchToMonth(monthDate)}
                    >
                      {formatShortMonth(monthDate)}
                    </h4>
                    {monthHasData && (
                      <Badge variant="secondary" className="text-xs px-1 py-0 h-4">
                        {monthRecordCount}
                      </Badge>
                    )}
                  </div>
                  
                  {/* 小型日历 */}
                  <div 
                    className="p-1 cursor-pointer hover:bg-gray-50 rounded transition-colors"
                    onClick={() => switchToMonth(monthDate)}
                  >
                    {/* 星期标题 */}
                    <div className="grid grid-cols-7 gap-1 mb-1">
                      {['日', '一', '二', '三', '四', '五', '六'].map(day => (
                        <div key={day} className="text-xs text-gray-400 text-center">
                          {day}
                        </div>
                      ))}
                    </div>
                    
                    {/* 日期格子 */}
                    <div className="grid grid-cols-7 gap-1">
                      {compactDays.slice(0, 35).map((date, dayIndex) => { // 只显示5周
                        const dateKey = formatDate(date)
                        const isCurrentMonthDay = date.getMonth() === monthDate.getMonth()
                        const isTodayDay = dateKey === today
                        const hasRecordDay = hasRecords(date)
                        
                        return (
                          <div
                            key={dayIndex}
                            className={cn(
                              "w-6 h-6 flex items-center justify-center text-xs relative",
                              !isCurrentMonthDay && "text-gray-300",
                              isTodayDay && "bg-blue-100 text-blue-900 rounded-full",
                              hasRecordDay && isCurrentMonthDay && "text-green-600 font-medium"
                            )}
                          >
                            {date.getDate()}
                            {hasRecordDay && isCurrentMonthDay && (
                              <div className="absolute bottom-0 right-0 w-1 h-1 bg-green-500 rounded-full"></div>
                            )}
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        )}
        
        {/* 图例 */}
        <div className="flex flex-wrap items-center gap-4 text-sm">
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 bg-blue-100 rounded"></div>
            <span>今天</span>
          </div>
          <div className="flex items-center gap-1">
            <div className="w-3 h-3 bg-green-50 border-2 border-green-200 rounded"></div>
            <span>有就诊记录</span>
          </div>
          <div className="text-xs text-gray-500">
            {viewMode === 'month' ? '点击有记录的日期查看详情' : '点击月份查看详情'}
          </div>
        </div>

        {/* 如果没有记录显示提示 */}
        {records.length === 0 && (
          <div className="text-center py-8">
            <CalendarIcon className="h-12 w-12 text-gray-400 mx-auto mb-4" />
            <p className="text-gray-500">暂无医疗记录</p>
            <p className="text-sm text-gray-400 mt-2">添加就诊记录后，相关日期会在日历中标记显示</p>
          </div>
        )}
      </CardContent>
      
      {/* 选中日期的详情对话框 */}
      <Dialog open={!!selectedDate} onOpenChange={(open) => !open && setSelectedDate(null)}>
        <DialogContent className="sm:max-w-[700px] max-h-[80vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarIcon className="h-5 w-5" />
              {selectedDate && formatDisplayDate(selectedDate)}的就诊记录
            </DialogTitle>
            <DialogDescription>
              共{selectedDateRecords.length}条记录
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-6">
            {selectedDateRecords.map((record, index) => (
              <div key={record.id}>
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row justify-between items-start gap-2">
                    <div>
                      <h4 className="font-medium text-lg">{record.familyMemberName}</h4>
                      <p className="text-sm text-gray-600">
                        {record.hospital} · {record.department}
                      </p>
                    </div>
                    <Badge variant="outline">{record.doctor}</Badge>
                  </div>
                  
                  <div className="grid grid-cols-1 gap-4">
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <FileText className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">症状</span>
                      </div>
                      <p className="text-sm text-gray-700 pl-6">{record.symptoms}</p>
                    </div>
                    
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Stethoscope className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">诊断</span>
                      </div>
                      <p className="text-sm text-gray-700 pl-6">{record.diagnosis}</p>
                    </div>
                    
                    <div>
                      <div className="flex items-center gap-2 mb-2">
                        <Pill className="h-4 w-4 text-gray-500" />
                        <span className="text-sm font-medium">处方</span>
                      </div>
                      <p className="text-sm text-gray-700 pl-6">{record.prescription}</p>
                    </div>
                    
                    {record.notes && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <FileText className="h-4 w-4 text-gray-500" />
                          <span className="text-sm font-medium">备注</span>
                        </div>
                        <p className="text-sm text-gray-700 pl-6">{record.notes}</p>
                      </div>
                    )}
                    
                    {record.followUpDate && (
                      <div>
                        <div className="flex items-center gap-2 mb-2">
                          <Clock className="h-4 w-4 text-gray-500" />
                          <span className="text-sm font-medium">复诊日期</span>
                        </div>
                        <p className="text-sm text-blue-600 pl-6">
                          {formatDisplayDate(record.followUpDate)}
                        </p>
                      </div>
                    )}
                  </div>
                </div>
                
                {index < selectedDateRecords.length - 1 && <Separator />}
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </Card>
  )
}