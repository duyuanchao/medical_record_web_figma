import React, { useState, useRef, useCallback, useEffect } from 'react'
import { Button } from './ui/button'
import { Card, CardContent } from './ui/card'
import { Label } from './ui/label'
import { Progress } from './ui/progress'
import { toast } from 'sonner@2.0.3'
import { 
  Upload, 
  X, 
  Image as ImageIcon, 
  FileText, 
  Loader2,
  Camera,
  ScanText,
  Sparkles,
  CheckCircle,
  AlertCircle,
  File
} from 'lucide-react'
import { projectId } from '../utils/supabase/info'

interface ImageUploadProps {
  accessToken: string
  onImageAnalyzed?: (analysis: any) => void
  onImagesChange?: (images: string[]) => void
  maxImages?: number
  initialImages?: string[]
}

interface UploadedImage {
  id: string
  url: string
  name: string
  size: number
  isProcessing?: boolean
  uploadedAt?: string
}

interface UploadProgress {
  fileName: string
  fileSize: number
  progress: number
  status: 'uploading' | 'processing' | 'success' | 'error'
  error?: string
}

export default function ImageUpload({ 
  accessToken, 
  onImageAnalyzed, 
  onImagesChange,
  maxImages = 5,
  initialImages = []
}: ImageUploadProps) {
  const [images, setImages] = useState<UploadedImage[]>([])
  const [isLoadingInitial, setIsLoadingInitial] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [isProcessing, setIsProcessing] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [uploadProgress, setUploadProgress] = useState<UploadProgress | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Load initial images if provided
  useEffect(() => {
    if (initialImages && initialImages.length > 0) {
      loadInitialImages()
    }
  }, [initialImages])

  const loadInitialImages = async () => {
    if (!initialImages || initialImages.length === 0) return
    
    setIsLoadingInitial(true)
    try {
      const imagePromises = initialImages.map(async (imageId) => {
        try {
          const response = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/images/${imageId}`, {
            headers: { 'Authorization': `Bearer ${accessToken}` }
          })
          
          if (response.ok) {
            const imageData = await response.json()
            return {
              id: imageId,
              url: imageData.url,
              name: imageData.metadata?.originalName || 'image',
              size: imageData.metadata?.size || 0,
              uploadedAt: imageData.metadata?.uploadedAt
            }
          }
          return null
        } catch (error) {
          console.error('Error loading initial image:', error)
          return null
        }
      })
      
      const loadedImages = await Promise.all(imagePromises)
      const validImages = loadedImages.filter(img => img !== null) as UploadedImage[]
      
      setImages(validImages)
      
      // Update parent with initial image IDs
      if (onImagesChange && validImages.length > 0) {
        onImagesChange(validImages.map(img => img.id))
      }
    } catch (error) {
      console.error('Error loading initial images:', error)
    } finally {
      setIsLoadingInitial(false)
    }
  }

  const handleDrag = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }, [])

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFiles(e.dataTransfer.files)
    }
  }, [])

  const handleFileInput = useCallback((e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFiles(e.target.files)
    }
  }, [])

  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes'
    const k = 1024
    const sizes = ['Bytes', 'KB', 'MB', 'GB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }

  const handleFiles = async (files: FileList) => {
    if (images.length >= maxImages) {
      toast.error(`最多只能上传${maxImages}张图片`)
      return
    }

    const file = files[0]
    
    // Validate file type
    if (!file.type.startsWith('image/')) {
      toast.error('请选择图片文件')
      return
    }

    // Validate file size (10MB max)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('图片大小不能超过10MB')
      return
    }

    setIsUploading(true)
    setUploadProgress({
      fileName: file.name,
      fileSize: file.size,
      progress: 0,
      status: 'uploading'
    })

    try {
      // Simulate upload progress
      let progress = 0
      const progressInterval = setInterval(() => {
        progress += Math.random() * 20
        if (progress > 90) {
          clearInterval(progressInterval)
          setUploadProgress(prev => prev ? { ...prev, progress: 90 } : null)
        } else {
          setUploadProgress(prev => prev ? { ...prev, progress } : null)
        }
      }, 200)

      // Convert file to base64
      const reader = new FileReader()
      reader.onload = async (e) => {
        const base64Data = e.target?.result as string
        
        // Complete the progress to 100%
        clearInterval(progressInterval)
        setUploadProgress(prev => prev ? { ...prev, progress: 95, status: 'processing' } : null)
        
        // Upload image
        const uploadResponse = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/images/upload`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'Authorization': `Bearer ${accessToken}`
          },
          body: JSON.stringify({
            imageData: base64Data,
            fileName: file.name
          })
        })

        if (!uploadResponse.ok) {
          throw new Error('图片上传失败')
        }

        const uploadResult = await uploadResponse.json()
        
        // Complete upload
        setUploadProgress(prev => prev ? { ...prev, progress: 100, status: 'success' } : null)
        
        // Add to images list
        const newImage: UploadedImage = {
          id: uploadResult.imageId,
          url: uploadResult.url,
          name: file.name,
          size: file.size,
          uploadedAt: new Date().toISOString()
        }
        
        console.group('📁 图片上传成功')
        console.log('图片ID:', newImage.id)
        console.log('文件名:', newImage.name)
        console.log('文件大小:', formatFileSize(newImage.size))
        console.log('上传时间:', new Date(newImage.uploadedAt).toLocaleString('zh-CN'))
        console.log('可点击"AI识别"按钮进行智能分析')
        console.groupEnd()
        
        setImages(prev => [...prev, newImage])
        
        // Update parent component
        if (onImagesChange) {
          onImagesChange([...images.map(img => img.id), newImage.id])
        }

        // Clear progress after a short delay to show success
        setTimeout(() => {
          setUploadProgress(null)
        }, 1500)

        toast.success('图片上传成功')
      }
      
      reader.onerror = () => {
        setUploadProgress(prev => prev ? { ...prev, status: 'error', error: '文件读取失败' } : null)
        throw new Error('文件读取失败')
      }
      
      reader.readAsDataURL(file)
    } catch (error: any) {
      console.error('Upload error:', error)
      setUploadProgress(prev => prev ? { 
        ...prev, 
        status: 'error', 
        error: error.message || '上传失败' 
      } : null)
      toast.error(error.message || '图片上传失败')
      
      // Clear progress after showing error
      setTimeout(() => {
        setUploadProgress(null)
      }, 3000)
    } finally {
      setIsUploading(false)
    }
  }

  const removeImage = (imageId: string) => {
    const updatedImages = images.filter(img => img.id !== imageId)
    setImages(updatedImages)
    
    if (onImagesChange) {
      onImagesChange(updatedImages.map(img => img.id))
    }
  }

  const processImageWithOCR = async (image: UploadedImage) => {
    setIsProcessing(true)
    
    // Update image processing state
    setImages(prev => prev.map(img => 
      img.id === image.id ? { ...img, isProcessing: true } : img
    ))
    
    try {
      // Step 1: AI Image Recognition
      console.group('🔍 开始AI图片文字识别')
      console.log('图片信息:', {
        id: image.id,
        name: image.name,
        size: formatFileSize(image.size)
      })
      console.log('调用阿里云通义千问多模态AI...')
      console.groupEnd()
      
      toast.info('正在使用阿里云通义千问多模态AI识别图片文字...')
      const ocrResponse = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/images/ocr`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          imageId: image.id
        })
      })

      console.log('AI识别请求状态码:', ocrResponse.status)
      
      if (!ocrResponse.ok) {
        const errorText = await ocrResponse.text()
        console.error('AI识别请求失败:')
        console.error('状态码:', ocrResponse.status)
        console.error('错误内容:', errorText)
        
        try {
          const errorJson = JSON.parse(errorText)
          console.error('解析后的错误:', errorJson)
          throw new Error(`AI识别失败: ${errorJson.error || errorText}`)
        } catch (parseError) {
          throw new Error(`AI识别失败: HTTP ${ocrResponse.status} - ${errorText}`)
        }
      }

      const ocrResult = await ocrResponse.json()
      
      if (!ocrResult.text || ocrResult.text.trim() === '') {
        toast.error('未能识别到文字内容')
        return
      }

      // Detailed AI recognition result logging
      console.group('📄 AI图片识别结果')
      console.log('状态:', ocrResult.fallback ? '使用回退数据' : '真实AI识别')
      console.log('置信度:', ocrResult.confidence ? `${(ocrResult.confidence * 100).toFixed(1)}%` : '未知')
      console.log('文字长度:', ocrResult.text.length)
      console.log('原始文本:')
      console.log('---开始---')
      console.log(ocrResult.text)
      console.log('---结束---')
      
      if (ocrResult.fallback) {
        console.warn('⚠️ 这是演示数据，不是真实的AI识别结果')
        console.warn('可能的原因：')
        console.warn('1. 阿里云API密钥配置错误')
        console.warn('2. 网络连接问题')
        console.warn('3. API调用限制')
        console.warn('4. 图片格式不支持')
      } else {
        console.log('✅ 真实AI识别成功')
      }
      console.groupEnd()

      // Show different message for fallback AI recognition
      if (ocrResult.fallback) {
        toast.error('⚠️ 阿里云AI识别调用失败，使用演示数据进行文字识别', {
          description: '请检查控制台查看详细信息'
        })
      } else {
        toast.success(`阿里云AI识别成功(置信度: ${(ocrResult.confidence * 100).toFixed(1)}%)，正在分析内容...`)
      }

      // Step 2: AI Analysis
      const analysisResponse = await fetch(`https://${projectId}.supabase.co/functions/v1/make-server-352565ad/images/analyze`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${accessToken}`
        },
        body: JSON.stringify({
          ocrText: ocrResult.text
        })
      })

      if (!analysisResponse.ok) {
        throw new Error('AI分析失败')
      }

      const analysisResult = await analysisResponse.json()
      
      // Detailed AI analysis result logging
      console.group('🤖 AI信息提取结果')
      console.log('基于识别文本:', ocrResult.fallback ? '演示数据' : '真实AI识别')
      console.log('提取结果:')
      console.table(analysisResult.analysis)
      console.groupEnd()
      
      if (onImageAnalyzed && analysisResult.analysis) {
        onImageAnalyzed(analysisResult.analysis)
        
        // Check if any meaningful data was extracted
        const analysis = analysisResult.analysis
        const hasData = analysis.hospital || analysis.department || analysis.doctor || 
                       analysis.symptoms || analysis.diagnosis || analysis.prescription
        
        if (hasData) {
          const extractedFields = []
          if (analysis.hospital) extractedFields.push('医院')
          if (analysis.department) extractedFields.push('科室')
          if (analysis.doctor) extractedFields.push('医生')
          if (analysis.symptoms) extractedFields.push('症状')
          if (analysis.diagnosis) extractedFields.push('诊断')
          if (analysis.prescription) extractedFields.push('处方')
          
          console.group('📝 表单自动填充')
          console.log('成功提取的字段:', extractedFields)
          console.log('详细数据:')
          extractedFields.forEach(field => {
            const key = {
              '医院': 'hospital',
              '科室': 'department', 
              '医生': 'doctor',
              '症状': 'symptoms',
              '诊断': 'diagnosis',
              '处方': 'prescription'
            }[field]
            if (key) {
              console.log(`${field}:`, analysis[key])
            }
          })
          console.groupEnd()
          
          toast.success(`AI分析完成，已提取: ${extractedFields.join('、')}`)
        } else {
          toast.info('AI分析完成，但未能从图片中提取到结构化信息')
          console.warn('⚠️ AI分析未提取到有效数据，可能原因：')
          console.warn('1. 图片中没有医疗相关信息')
          console.warn('2. 图片质量不清晰')
          console.warn('3. AI模型无法识别该格式的医疗文档')
        }
      }

    } catch (error: any) {
      console.group('❌ OCR/AI分析错��')
      console.error('错误详情:', error)
      console.error('错误类型:', error.constructor.name)
      console.error('错误消息:', error.message)
      console.error('图片信息:', {
        id: image.id,
        name: image.name,
        size: image.size
      })
      console.groupEnd()
      
      toast.error(error.message || '图片处理失败', {
        description: '请检查控制台查看详细错误信息'
      })
    } finally {
      setIsProcessing(false)
      
      // Update image processing state
      setImages(prev => prev.map(img => 
        img.id === image.id ? { ...img, isProcessing: false } : img
      ))
    }
  }

  const openCamera = () => {
    if (fileInputRef.current) {
      // Set capture attribute for mobile camera
      fileInputRef.current.setAttribute('capture', 'environment')
      fileInputRef.current.click()
    }
  }

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'uploading':
        return <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
      case 'processing':
        return <Loader2 className="h-4 w-4 animate-spin text-orange-600" />
      case 'success':
        return <CheckCircle className="h-4 w-4 text-green-600" />
      case 'error':
        return <AlertCircle className="h-4 w-4 text-red-600" />
      default:
        return null
    }
  }

  const getStatusText = (status: string) => {
    switch (status) {
      case 'uploading':
        return '正在上传...'
      case 'processing':
        return '正在处理...'
      case 'success':
        return '上传成功'
      case 'error':
        return '上传失败'
      default:
        return ''
    }
  }

  return (
    <div className="space-y-4">
      <Label>医疗图片（处方单、检查报告等）</Label>
      
      {/* Loading Initial Images */}
      {isLoadingInitial && (
        <div className="text-center py-4">
          <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
          <p className="text-sm text-gray-500">正在加载现有图片...</p>
        </div>
      )}
      
      {/* Upload Area */}
      <div
        className={`border-2 border-dashed rounded-lg p-6 text-center transition-colors ${
          dragActive 
            ? 'border-blue-500 bg-blue-50' 
            : 'border-gray-300 hover:border-gray-400'
        } ${isUploading ? 'opacity-50 pointer-events-none' : ''}`}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          onChange={handleFileInput}
          className="hidden"
        />
        
        <div className="space-y-4">
          <Upload className="h-12 w-12 text-gray-400 mx-auto" />
          <div>
            <p className="text-lg">拖拽图片到此处或点击上传</p>
            <p className="text-sm text-gray-500 mt-1">
              支持 JPG、PNG、WebP 格式，最大 10MB
            </p>
          </div>
          
          <div className="flex justify-center gap-2">
            <Button 
              type="button" 
              variant="outline" 
              onClick={() => fileInputRef.current?.click()}
              disabled={isUploading || images.length >= maxImages}
            >
              <ImageIcon className="h-4 w-4 mr-2" />
              选择图片
            </Button>
            
            <Button 
              type="button" 
              variant="outline" 
              onClick={openCamera}
              disabled={isUploading || images.length >= maxImages}
            >
              <Camera className="h-4 w-4 mr-2" />
              拍照
            </Button>
          </div>
        </div>
      </div>

      {/* Upload Progress */}
      {uploadProgress && (
        <Card className="border-l-4 border-l-blue-500">
          <CardContent className="p-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {getStatusIcon(uploadProgress.status)}
                  <div>
                    <p className="text-sm font-medium">{uploadProgress.fileName}</p>
                    <p className="text-xs text-gray-500">{formatFileSize(uploadProgress.fileSize)}</p>
                  </div>
                </div>
                <div className="text-right">
                  <p className="text-sm font-medium">{Math.round(uploadProgress.progress)}%</p>
                  <p className="text-xs text-gray-500">{getStatusText(uploadProgress.status)}</p>
                </div>
              </div>
              
              <Progress 
                value={uploadProgress.progress} 
                className={`h-2 ${
                  uploadProgress.status === 'error' ? 'bg-red-100' : 
                  uploadProgress.status === 'success' ? 'bg-green-100' : 'bg-blue-100'
                }`}
              />
              
              {uploadProgress.status === 'error' && uploadProgress.error && (
                <p className="text-xs text-red-600 mt-1">{uploadProgress.error}</p>
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Uploaded Images */}
      {images.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>已上传的图片 ({images.length}/{maxImages})</Label>
            {images.length > 0 && (
              <p className="text-xs text-gray-500">
                总大小: {formatFileSize(images.reduce((sum, img) => sum + img.size, 0))}
              </p>
            )}
          </div>
          
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {images.map((image) => (
              <Card key={image.id} className={`transition-all ${
                image.isProcessing ? 'ring-2 ring-blue-500 ring-opacity-50' : ''
              }`}>
                <CardContent className="p-4">
                  <div className="space-y-3">
                    {/* Image Preview */}
                    <div className="aspect-video bg-gray-100 rounded-lg overflow-hidden relative">
                      <img
                        src={image.url}
                        alt={image.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                          e.currentTarget.src = 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iMjQiIGhlaWdodD0iMjQiIHZpZXdCb3g9IjAgMCAyNCAyNCIgZmlsbD0ibm9uZSIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj4KPHJlY3Qgd2lkdGg9IjI0IiBoZWlnaHQ9IjI0IiBmaWxsPSIjRjNGNEY2Ii8+CjxwYXRoIGQ9Ik0xMiA5QzEwLjM0IDkgOSAxMC4zNCA5IDEyQzkgMTMuNjYgMTAuMzQgMTUgMTIgMTVDMTMuNjYgMTUgMTUgMTMuNjYgMTUgMTJDMTUgMTAuMzQgMTMuNjYgOSAxMiA5WiIgZmlsbD0iIzk3OTk5RCIvPgo8L3N2Zz4K'
                        }}
                      />
                      {image.isProcessing && (
                        <div className="absolute inset-0 bg-black bg-opacity-50 flex items-center justify-center">
                          <div className="text-white text-center">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto mb-2" />
                            <p className="text-sm">处理中...</p>
                          </div>
                        </div>
                      )}
                    </div>
                    
                    {/* Image Info */}
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <File className="h-4 w-4 text-gray-500" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm truncate" title={image.name}>{image.name}</p>
                          <p className="text-xs text-gray-500">
                            {formatFileSize(image.size)}
                            {image.uploadedAt && (
                              <span className="ml-2">
                                {new Date(image.uploadedAt).toLocaleTimeString('zh-CN', {
                                  hour: '2-digit',
                                  minute: '2-digit'
                                })}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>
                      
                      {/* Action Buttons */}
                      <div className="flex gap-2">
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => processImageWithOCR(image)}
                          disabled={isProcessing || image.isProcessing}
                          className="flex-1"
                          title="使用阿里云通义千问多模态AI识别图片文字"
                        >
                          {image.isProcessing ? (
                            <>
                              <Loader2 className="h-4 w-4 mr-1 animate-spin" />
                              处理中...
                            </>
                          ) : (
                            <>
                              <ScanText className="h-4 w-4 mr-1" />
                              AI识别
                            </>
                          )}
                        </Button>
                        
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => removeImage(image.id)}
                          disabled={isProcessing || image.isProcessing}
                          className="text-red-600 hover:text-red-700"
                        >
                          <X className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
          
          {/* AI Analysis Hint */}
          <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
            <div className="flex items-start gap-3">
              <Sparkles className="h-5 w-5 text-blue-600 mt-0.5 flex-shrink-0" />
              <div className="space-y-1">
                <p className="text-sm text-blue-900">阿里云AI智能识别</p>
                <p className="text-xs text-blue-700">
                  点击"AI识别"按钮，使用阿里云通义千问多模态大模型直接识别处方单、检查报告等医疗文档中的文字，
                  并通过AI智能提取症状、诊断、用药等信息自动填充到表单中。
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}