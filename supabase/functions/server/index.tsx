import { Hono } from 'npm:hono'
import { cors } from 'npm:hono/cors'
import { logger } from 'npm:hono/logger'
import { createClient } from 'npm:@supabase/supabase-js'
import * as kv from './kv_store.tsx'
import { createHmac } from 'node:crypto'

const app = new Hono()

app.use('*', cors({
  origin: '*',
  allowHeaders: ['Content-Type', 'Authorization'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
}))

app.use('*', logger(console.log))

// Initialize Supabase clients
const getSupabaseAdmin = () => createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
)

const getSupabaseClient = () => createClient(
  Deno.env.get('SUPABASE_URL')!,
  Deno.env.get('SUPABASE_ANON_KEY')!
)

// Initialize Storage Bucket
const initializeBucket = async () => {
  const supabase = getSupabaseAdmin()
  const bucketName = 'make-352565ad-medical-images'
  
  try {
    const { data: buckets, error: listError } = await supabase.storage.listBuckets()
    
    if (listError) {
      console.error('Error listing buckets:', listError)
      return
    }
    
    const bucketExists = buckets?.some(bucket => bucket.name === bucketName)
    
    if (!bucketExists) {
      console.log('Creating storage bucket:', bucketName)
      const { error } = await supabase.storage.createBucket(bucketName, {
        public: false,
        fileSizeLimit: 10485760, // 10MB
        allowedMimeTypes: ['image/jpeg', 'image/png', 'image/jpg', 'image/webp']
      })
      
      if (error) {
        // If bucket already exists, that's fine - just log and continue
        if (error.message?.includes('already exists') || error.statusCode === '409') {
          console.log('Storage bucket already exists:', bucketName)
        } else {
          console.error('Error creating bucket:', error)
        }
      } else {
        console.log('Storage bucket created successfully')
      }
    } else {
      console.log('Storage bucket already exists:', bucketName)
    }
  } catch (error) {
    // Don't throw error, just log it to avoid breaking the server startup
    console.error('Error initializing bucket (non-fatal):', error)
  }
}

// Custom KV functions with proper error handling and debugging
const kvSetWithLog = async (key: string, value: any) => {
  try {
    console.log(`📝 KV SET: ${key}`)
    await kv.set(key, value)
    console.log(`✅ KV SET 成功: ${key}`)
    return true
  } catch (error) {
    console.error(`❌ KV SET 失败: ${key}`, error)
    return false
  }
}

const kvGetWithLog = async (key: string) => {
  try {
    console.log(`📖 KV GET: ${key}`)
    const value = await kv.get(key)
    console.log(`${value ? '✅' : '⚠️'} KV GET ${value ? '成功' : '未找到'}: ${key}`)
    return value
  } catch (error) {
    console.error(`❌ KV GET 失败: ${key}`, error)
    return null
  }
}

const kvDelWithLog = async (key: string) => {
  try {
    console.log(`🗑️ KV DEL: ${key}`)
    await kv.del(key)
    console.log(`✅ KV DEL 成功: ${key}`)
    return true
  } catch (error) {
    console.error(`❌ KV DEL 失败: ${key}`, error)
    return false
  }
}

const kvGetByPrefixWithLog = async (prefix: string) => {
  try {
    console.log(`🔍 KV GET_BY_PREFIX: ${prefix}`)
    
    // Use direct Supabase query to get both key and value
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase
      .from('kv_store_352565ad')
      .select('key, value')
      .like('key', prefix + '%')
    
    if (error) {
      console.error(`❌ KV GET_BY_PREFIX 失败: ${prefix}`, error)
      return []
    }
    
    const results = data || []
    console.log(`${results.length > 0 ? '✅' : '⚠️'} KV GET_BY_PREFIX ${results.length > 0 ? '成功' : '未找到数据'}: ${prefix} (找到 ${results.length} 条记录)`)
    
    return results
  } catch (error) {
    console.error(`❌ KV GET_BY_PREFIX 异常: ${prefix}`, error)
    return []
  }
}

// Initialize bucket on startup
initializeBucket()

// Log environment variables status on startup
console.log('=== 服务器启动 - 环境变量检查 ===')
console.log('SUPABASE_URL:', Deno.env.get('SUPABASE_URL') ? '已设置' : '未设置')
console.log('SUPABASE_ANON_KEY:', Deno.env.get('SUPABASE_ANON_KEY') ? '已设置' : '未设置')
console.log('SUPABASE_SERVICE_ROLE_KEY:', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ? '已设置' : '未设置')
console.log('ALIBABA_CLOUD_ACCESS_KEY_ID:', Deno.env.get('ALIBABA_CLOUD_ACCESS_KEY_ID') ? '已设置' : '未设置')
console.log('ALIBABA_CLOUD_ACCESS_KEY_SECRET:', Deno.env.get('ALIBABA_CLOUD_ACCESS_KEY_SECRET') ? '已设置' : '未设置')
console.log('ALIBABA_CLOUD_API_KEY:', Deno.env.get('ALIBABA_CLOUD_API_KEY') ? '已设置' : '未设置')
console.log('===============================')

// Auth middleware
const requireAuth = async (request: Request) => {
  const accessToken = request.headers.get('Authorization')?.split(' ')[1]
  if (!accessToken) {
    return { user: null, error: 'No access token provided' }
  }
  
  const supabase = getSupabaseAdmin()
  const { data: { user }, error } = await supabase.auth.getUser(accessToken)
  
  if (error || !user?.id) {
    return { user: null, error: 'Unauthorized' }
  }
  
  return { user, error: null }
}

// Helper function to convert base64 to Uint8Array
const base64ToUint8Array = (base64: string): Uint8Array => {
  const binaryString = atob(base64)
  const bytes = new Uint8Array(binaryString.length)
  for (let i = 0; i < binaryString.length; i++) {
    bytes[i] = binaryString.charCodeAt(i)
  }
  return bytes
}

// Helper function to generate UTC timestamp
const getUTCTimestamp = (): string => {
  return new Date().toISOString().replace(/\.\d{3}Z$/, 'Z')
}

// Helper function to generate nonce
const generateNonce = (): string => {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

// Helper function to encode URI component for Alibaba Cloud API
const alibabaPercentEncode = (str: string): string => {
  return encodeURIComponent(str)
    .replace(/\+/g, '%20')
    .replace(/\*/g, '%2A')
    .replace(/%7E/g, '~')
}

// Helper function to create Alibaba Cloud signature - Corrected Version
const createSignature = (
  accessKeySecret: string,
  method: string,
  parameters: Record<string, string>
): string => {
  console.log('=== 开始生成阿里云API签名 ===')
  console.log('HTTP方法:', method)
  console.log('原始参数:', parameters)
  
  // Step 1: Sort parameters by key (case-sensitive)
  const sortedKeys = Object.keys(parameters).sort()
  console.log('排序后的参数键:', sortedKeys)
  
  // Step 2: Create canonicalized query string
  const canonicalizedQueryString = sortedKeys
    .map(key => `${alibabaPercentEncode(key)}=${alibabaPercentEncode(parameters[key])}`)
    .join('&')
  
  console.log('规范化查询字符串:', canonicalizedQueryString)
  
  // Step 3: Create string to sign
  // Format: HTTPMethod&percentEncode("/")&percentEncode(CanonicalizedQueryString)
  const stringToSign = `${method}&${alibabaPercentEncode('/')}&${alibabaPercentEncode(canonicalizedQueryString)}`
  
  console.log('待签名字符串:', stringToSign)
  
  // Step 4: Generate signature using HMAC-SHA1
  // Signing key is: AccessKeySecret + "&" (note the ampersand at the end)
  const signingKey = accessKeySecret + '&'
  console.log('签名密钥长度:', signingKey.length)
  
  const hmac = createHmac('sha1', signingKey)
  hmac.update(stringToSign, 'utf8')
  const signature = hmac.digest('base64')
  
  console.log('生成的签名:', signature)
  console.log('=== 签名生成完成 ===')
  
  return signature
}

// Image upload endpoint
app.post('/make-server-352565ad/images/upload', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const { imageData, fileName, recordId } = await c.req.json()
    
    if (!imageData || !fileName) {
      return c.json({ error: 'Image data and filename are required' }, 400)
    }
    
    const supabase = getSupabaseAdmin()
    const bucketName = 'make-352565ad-medical-images'
    
    // Generate unique filename
    const timestamp = Date.now()
    const uniqueFileName = `${user.id}/${timestamp}-${fileName}`
    
    // Convert base64 to Uint8Array
    const base64Data = imageData.split(',')[1] // Remove data:image/...;base64, prefix
    const imageBytes = base64ToUint8Array(base64Data)
    
    // Upload to Supabase Storage
    const { data, error } = await supabase.storage
      .from(bucketName)
      .upload(uniqueFileName, imageBytes, {
        contentType: 'image/jpeg',
        duplex: 'half'
      })
    
    if (error) {
      console.error('Storage upload error:', error)
      return c.json({ error: 'Failed to upload image' }, 500)
    }
    
    // Create signed URL for the uploaded image
    const { data: signedUrl, error: urlError } = await supabase.storage
      .from(bucketName)
      .createSignedUrl(uniqueFileName, 3600) // 1 hour expiry
    
    if (urlError) {
      console.error('Error creating signed URL:', urlError)
      return c.json({ error: 'Failed to create image URL' }, 500)
    }
    
    // Store image metadata
    const imageMetadata = {
      id: crypto.randomUUID(),
      userId: user.id,
      recordId: recordId || null,
      fileName: uniqueFileName,
      originalName: fileName,
      uploadedAt: new Date().toISOString(),
      path: data.path
    }
    
    await kvSetWithLog(`image:${user.id}:${imageMetadata.id}`, imageMetadata)
    
    return c.json({
      imageId: imageMetadata.id,
      url: signedUrl.signedUrl,
      path: data.path
    })
    
  } catch (error) {
    console.error('Image upload error:', error)
    return c.json({ error: 'Internal server error' }, 500)
  }
})

// Test endpoint for Alibaba Cloud AI API
app.post('/make-server-352565ad/test/ai', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const apiKey = Deno.env.get('ALIBABA_CLOUD_API_KEY')
    
    if (!apiKey) {
      return c.json({ error: '阿里云API密钥未配置' }, 500)
    }
    
    console.log('=== 测试阿里云AI API ===')
    console.log('API Key前缀:', apiKey.substring(0, 10) + '...')
    
    // Test with a simple text request
    const testRequest = {
      model: "qwen-plus",
      input: {
        messages: [
          {
            role: "user",
            content: "你好，请介绍一下阿里云通义千问的主要功能。"
          }
        ]
      },
      parameters: {
        temperature: 0.7,
        max_tokens: 100
      }
    }
    
    console.log('发起测试请求...')
    
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(testRequest)
    })
    
    console.log('响应状态:', response.status)
    
    if (response.ok) {
      const result = await response.json()
      console.log('测试成功，响应:', result)
      
      return c.json({
        success: true,
        message: 'AI API测试成功',
        response: result.output?.text || '测试响应',
        usage: result.usage
      })
    } else {
      const errorText = await response.text()
      console.error('测试失败:', errorText)
      
      return c.json({
        success: false,
        error: 'AI API测试失败',
        details: errorText
      }, response.status)
    }
    
  } catch (error) {
    console.error('AI API test error:', error)
    return c.json({ 
      success: false,
      error: 'AI API测试异常', 
      details: error.message 
    }, 500)
  }
})

// AI Image Analysis endpoint using Alibaba Cloud Qwen model
app.post('/make-server-352565ad/images/ocr', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const { imageId } = await c.req.json()
    
    if (!imageId) {
      return c.json({ error: 'Image ID is required' }, 400)
    }
    
    // Get image metadata
    const imageMetadata = await kvGetWithLog(`image:${user.id}:${imageId}`)
    if (!imageMetadata) {
      return c.json({ error: 'Image not found' }, 404)
    }
    
    const apiKey = Deno.env.get('ALIBABA_CLOUD_API_KEY')
    
    console.log('=== AI图片分析开始 ===')
    console.log('ALIBABA_CLOUD_API_KEY:', apiKey ? `${apiKey.substring(0, 10)}...` : '未设置')
    
    if (!apiKey) {
      console.error('❌ 阿里云API密钥未配置')
      return c.json({ error: '阿里云API密钥未配置' }, 500)
    }
    
    // Get image from Supabase Storage
    const supabase = getSupabaseAdmin()
    const { data: imageBlob, error: downloadError } = await supabase.storage
      .from('make-352565ad-medical-images')
      .download(imageMetadata.fileName)
    
    if (downloadError || !imageBlob) {
      console.error('Error downloading image:', downloadError)
      return c.json({ error: 'Failed to download image' }, 500)
    }
    
    // Convert blob to base64
    const arrayBuffer = await imageBlob.arrayBuffer()
    const uint8Array = new Uint8Array(arrayBuffer)
    const base64String = btoa(String.fromCharCode(...uint8Array))
    
    try {
      console.log('=== 开始调用通义千问多模态API ===')
      console.log('图片大小:', uint8Array.length, 'bytes')
      console.log('Base64长度:', base64String.length)
      
      // Prepare request for Qwen VL model - using corrected format
      const requestBody = {
        model: "qwen-vl-max",
        input: {
          messages: [
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: `请仔细识别这张医疗相关图片中的所有文字内容，并按原始格式输出。如果是处方单、检查报告、病历等医疗文档，请特别注意识别：
1. 医院名称
2. 科室
3. 医生姓名
4. 患者信息
5. 诊断内容
6. 处方药物
7. 用药说明
8. 检查结果
9. 日期信息
10. 其他重要医疗信息

请将识别的文字内容完整、准确地输出，保持原有的格式和结构。`
                },
                {
                  type: "image",
                  image: `data:image/jpeg;base64,${base64String}`
                }
              ]
            }
          ]
        },
        parameters: {
          temperature: 0.1,
          top_p: 0.1,
          max_tokens: 2000
        }
      }
      
      console.log('请求体准备完成，开始调用API...')
      console.log('请求体结构:', {
        model: requestBody.model,
        messageCount: requestBody.input.messages.length,
        contentItems: requestBody.input.messages[0].content.length,
        contentTypes: requestBody.input.messages[0].content.map(item => item.type)
      })
      
      // Call Qwen API
      const aiResponse = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/multimodal-generation/generation', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
          'X-DashScope-SSE': 'disable'
        },
        body: JSON.stringify(requestBody)
      })
      
      console.log('=== AI API响应 ===')
      console.log('状态码:', aiResponse.status)
      console.log('状态文本:', aiResponse.statusText)
      
      const responseText = await aiResponse.text()
      console.log('响应长度:', responseText.length, 'bytes')
      console.log('响应预览:', responseText.substring(0, 500) + (responseText.length > 500 ? '...' : ''))
      
      if (!aiResponse.ok) {
        console.error('=== AI API错误 ===')
        console.error('HTTP状态:', aiResponse.status, aiResponse.statusText)
        console.error('错误响应:', responseText)
        
        let errorDetails = 'Unknown error'
        try {
          const errorJson = JSON.parse(responseText)
          console.error('解析的错误:', errorJson)
          errorDetails = errorJson.message || errorJson.error?.message || 'AI API调用失败'
        } catch (parseError) {
          console.error('无法解析错误响应:', parseError)
        }
        
        throw new Error(`阿里云AI API错误: ${errorDetails}`)
      }
      
      // Parse successful response
      let aiResult
      try {
        aiResult = JSON.parse(responseText)
      } catch (parseError) {
        console.error('响应解析错误:', parseError)
        throw new Error('AI响应格式错误')
      }
      
      console.log('=== 解析AI响应 ===')
      console.log('响应类型:', typeof aiResult)
      console.log('请求ID:', aiResult.request_id)
      console.log('使用情况:', aiResult.usage)
      
      // Debug the response structure
      console.log('=== 响应结构详细分析 ===')
      console.log('aiResult keys:', Object.keys(aiResult))
      console.log('aiResult.output:', aiResult.output)
      if (aiResult.output) {
        console.log('aiResult.output keys:', Object.keys(aiResult.output))
        console.log('aiResult.output.choices:', aiResult.output.choices)
        if (aiResult.output.choices && aiResult.output.choices[0]) {
          console.log('choices[0]:', aiResult.output.choices[0])
          console.log('choices[0] keys:', Object.keys(aiResult.output.choices[0]))
          if (aiResult.output.choices[0].message) {
            console.log('message:', aiResult.output.choices[0].message)
            console.log('message keys:', Object.keys(aiResult.output.choices[0].message))
          }
        }
      }
      
      // Extract text content from AI response with flexible parsing
      let extractedText = ''
      
      // Try different possible response structures for multimodal API
      if (aiResult.output?.choices?.[0]?.message?.content) {
        const content = aiResult.output.choices[0].message.content
        if (typeof content === 'string') {
          extractedText = content
          console.log('✅ 使用 choices[0].message.content (string) 格式')
        } else if (Array.isArray(content)) {
          // If content is an array, find text content
          for (const item of content) {
            if (typeof item === 'string') {
              extractedText = item
              console.log('✅ 使用 choices[0].message.content (array string) 格式')
              break
            } else if (item && typeof item === 'object') {
              // Handle object with text property
              if (item.text && typeof item.text === 'string') {
                extractedText = item.text
                console.log('✅ 使用 choices[0].message.content (array object.text) 格式')
                break
              } else if (item.type === 'text' && item.text) {
                extractedText = item.text
                console.log('✅ 使用 choices[0].message.content (array typed text) 格式')
                break
              }
            }
          }
        }
      } else if (aiResult.output?.text) {
        // Fallback to simple text field
        extractedText = aiResult.output.text
        console.log('✅ 使用 output.text 格式')
      } else if (aiResult.choices?.[0]?.message?.content) {
        // Alternative structure without output wrapper
        const content = aiResult.choices[0].message.content
        if (typeof content === 'string') {
          extractedText = content
          console.log('✅ 使用 choices[0].message.content (alternative) 格式')
        } else if (Array.isArray(content)) {
          // Handle array in alternative structure
          for (const item of content) {
            if (typeof item === 'string') {
              extractedText = item
              console.log('✅ 使用 choices[0].message.content (alternative array string) 格式')
              break
            } else if (item && typeof item === 'object' && item.text) {
              extractedText = item.text
              console.log('✅ 使用 choices[0].message.content (alternative array object.text) 格式')
              break
            }
          }
        }
      } else if (aiResult.text) {
        // Simple text field
        extractedText = aiResult.text
        console.log('✅ 使用 text 格式')
      }
      
      if (!extractedText) {
        console.error('❌ 无法从响应中提取文字内容')
        console.error('完整响应结构:', JSON.stringify(aiResult, null, 2))
        throw new Error('AI响应数据格式不支持 - 无法提取文字内容')
      }
      
      console.log('=== AI图片识别结果 ===')
      console.log('识别文字长度:', extractedText.length)
      console.log('文字内容预览:', extractedText.substring(0, 300) + (extractedText.length > 300 ? '...' : ''))
      console.log('输入Token数:', aiResult.usage?.input_tokens || 'N/A')
      console.log('输出Token数:', aiResult.usage?.output_tokens || 'N/A')
      
      if (!extractedText.trim()) {
        console.warn('AI识别的文字内容为空')
        throw new Error('AI未能从图片中识别出文字内容')
      }
      
      console.log('✅ AI图片识别成功完成')
      return c.json({ 
        text: extractedText,
        confidence: 0.95, // AI模型通常有较高置信度
        fallback: false,
        usage: aiResult.usage
      })
      
    } catch (apiError) {
      console.error('=== AI图片识别异常 ===')
      console.error('错误类型:', apiError.constructor.name)
      console.error('错误消息:', apiError.message)
      console.error('错误堆栈:', apiError.stack)
      
      // Fallback to demo data
      console.log('⚠️ 使用演示数据代替真实AI识别结果')
      
      const demoText = `
        北京协和医院
        门诊处方
        
        患者: 张三
        科室: 内科
        医生: 李医生
        
        主诉: 头痛、发热3天
        诊断: 上呼吸道感染
        
        处方:
        1. 对乙酰氨基酚片 0.5g 每日3次
        2. 阿莫西林胶囊 0.25g 每日3次
        3. 维生素C片 0.1g 每日2次
        
        医嘱: 多休息，多饮水
        复诊: 3天后如症状未缓解请复诊
        
        开具日期: 2025年1月17日
      `.trim()
      
      return c.json({ 
        text: demoText,
        confidence: 0.85,
        fallback: true
      })
    }
    
  } catch (error) {
    console.error('AI Image Analysis endpoint error:', error)
    return c.json({ error: 'AI图片识别失败' }, 500)
  }
})

// AI analysis of OCR text - 完全使用大模型分析
app.post('/make-server-352565ad/images/analyze', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const { ocrText } = await c.req.json()
    
    if (!ocrText) {
      return c.json({ error: 'OCR text is required' }, 400)
    }
    
    const apiKey = Deno.env.get('ALIBABA_CLOUD_API_KEY')
    if (!apiKey) {
      console.error('❌ 阿里云API密钥未配置')
      // 返回基本的解析结果而不是错误
      return c.json({ 
        analysis: {
          hospital: '',
          department: '',
          doctor: '',
          symptoms: '',
          diagnosis: '',
          prescription: '',
          notes: '',
          visitDate: '',
          followUpDate: ''
        }
      })
    }
    
    console.log('=== 开始AI文本分析 ===')
    console.log('OCR文本长度:', ocrText.length)
    console.log('OCR文本预览:', ocrText.substring(0, 200) + (ocrText.length > 200 ? '...' : ''))
    
    // 使用更专业的提示词进行医疗信息提取
    const prompt = `你是一个专业的医疗文档信息提取专家。请仔细分析以下医疗文档的OCR识别文本，提取关键医疗信息并以标准JSON格式返回。

要求：
1. 只返回纯JSON格式，不要使用markdown代码块包装
2. 不要添加任何其他文字说明或注释
3. 如果某个字段无法从文本中提取到信息，请返回空字符串""
4. 日期格式统一为YYYY-MM-DD，如果无法确定具体日期则返回空字符串
5. 仔细识别和提取以下信息：

{
  "hospital": "医院名称",
  "department": "科室名称", 
  "doctor": "医生姓名",
  "symptoms": "症状描述",
  "diagnosis": "诊断结果",
  "prescription": "处方用药信息",
  "notes": "注意事项、医嘱或其他备注",
  "visitDate": "就诊日期(YYYY-MM-DD���式)",
  "followUpDate": "复诊日期(YYYY-MM-DD格式)"
}

需要分析的医疗文档文本：
${ocrText}

请直接返回JSON格式的分析结果：`
    
    try {
      console.log('调用阿里云通义千问进行文本分析...')
      
      const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
        method: 'POST',
        headers: {
          'Authorization': `Bearer ${apiKey}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          model: 'qwen-plus',
          input: {
            messages: [
              {
                role: 'user',
                content: prompt
              }
            ]
          },
          parameters: {
            temperature: 0.1,
            top_p: 0.9,
            max_tokens: 1500
          }
        })
      })
      
      console.log('AI文本分析响应状态:', response.status)
      
      if (!response.ok) {
        const errorText = await response.text()
        console.error('AI文本分析失败:', response.status, errorText)
        throw new Error(`AI分析API调用失败: ${response.status}`)
      }
      
      const result = await response.json()
      console.log('AI文本分析响应:', result)
      
      // 提取AI响应文本
      const aiResponse = result.output?.text || ''
      console.log('AI响应原文:', aiResponse)
      
      if (!aiResponse) {
        throw new Error('AI响应为空')
      }
      
      // 清理和解析JSON响应
      let jsonString = aiResponse.trim()
      
      // 移除可能的markdown代码块包装
      if (jsonString.startsWith('```json')) {
        jsonString = jsonString.replace(/^```json\s*/, '').replace(/\s*```$/, '')
      } else if (jsonString.startsWith('```')) {
        jsonString = jsonString.replace(/^```\s*/, '').replace(/\s*```$/, '')
      }
      
      // 移除可能的额外文本，只保留JSON部分
      const jsonMatch = jsonString.match(/\{[\s\S]*\}/)
      if (jsonMatch) {
        jsonString = jsonMatch[0]
      }
      
      console.log('清理后的JSON字符串:', jsonString)
      
      try {
        const analysisResult = JSON.parse(jsonString)
        console.log('=== AI分析结果 ===')
        console.log('解析成功:', analysisResult)
        
        // 验证结果格式并提供默认值
        const validatedResult = {
          hospital: analysisResult.hospital || '',
          department: analysisResult.department || '',
          doctor: analysisResult.doctor || '',
          symptoms: analysisResult.symptoms || '',
          diagnosis: analysisResult.diagnosis || '',
          prescription: analysisResult.prescription || '',
          notes: analysisResult.notes || '',
          visitDate: analysisResult.visitDate || '',
          followUpDate: analysisResult.followUpDate || ''
        }
        
        console.log('验证后的结果:', validatedResult)
        console.log('✅ AI文本分析成功完成')
        
        return c.json({ analysis: validatedResult })
        
      } catch (parseError) {
        console.error('JSON解析失败:', parseError)
        console.error('原始响应内容:', aiResponse)
        throw new Error('AI响应JSON格式无效')
      }
      
    } catch (aiError) {
      console.error('=== AI文本分析异常 ===')
      console.error('错误类型:', aiError.constructor.name)
      console.error('错误消息:', aiError.message)
      
      // 使用基本的关键词提取作为回退
      console.log('⚠️ 使用关键词提取作为回退方案')
      
      const fallbackAnalysis = {
        hospital: extractHospitalName(ocrText),
        department: extractDepartment(ocrText),
        doctor: extractDoctorName(ocrText),
        symptoms: extractSymptoms(ocrText),
        diagnosis: extractDiagnosis(ocrText),
        prescription: extractPrescription(ocrText),
        notes: extractNotes(ocrText),
        visitDate: extractVisitDate(ocrText),
        followUpDate: extractFollowUpDate(ocrText)
      }
      
      console.log('回退分析结果:', fallbackAnalysis)
      return c.json({ analysis: fallbackAnalysis })
    }
    
  } catch (error) {
    console.error('AI analysis endpoint error:', error)
    
    // 提供空的分析结果而不是错误
    const emptyAnalysis = {
      hospital: '',
      department: '',
      doctor: '',
      symptoms: '',
      diagnosis: '',
      prescription: '',
      notes: '',
      visitDate: '',
      followUpDate: ''
    }
    
    return c.json({ analysis: emptyAnalysis })
  }
})

// 回退的关键词提取函数 - 简化版本
const extractHospitalName = (text: string): string => {
  const patterns = [
    /([^，。\n]*(?:医院|医疗|诊所|卫生院|医疗中心|附属医院))/i,
    /([^，。\n]*(?:协和|同济|华西|湘雅|中山|瑞金|仁济|华山|复旦|北大|清华|交大))/i
  ]
  
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match && match[1] && match[1].length < 30) {
      return match[1].trim()
    }
  }
  return ''
}

const extractDepartment = (text: string): string => {
  const patterns = [
    /([^，。\n]*(?:科|科室|门诊|急诊|病房|中心))/i,
    /(内科|外科|儿科|妇科|骨科|心血管|神经|呼吸|消化|泌尿|肿瘤|皮肤|眼科|耳鼻喉|口腔|中医|康复|影像|检验|病理|麻醉|急诊|ICU)/i
  ]
  
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match && match[1] && match[1].length < 20) {
      return match[1].trim()
    }
  }
  return ''
}

const extractDoctorName = (text: string): string => {
  const patterns = [
    /(?:医生|医师|主任|大夫|主治|教授)：?\s*([^，。\n]{2,10})/i,
    /([^，。\n]*(?:医生|医师|主任|大夫|主治|教授|副教授|住院医师|主治医师|副主任医师|主任医师))/i
  ]
  
  for (const pattern of patterns) {
    const match = text.match(pattern)
    if (match && match[1] && match[1].length < 15) {
      return match[1].trim()
    }
  }
  return ''
}

const extractSymptoms = (text: string): string => {
  const symptomsKeywords = ['症状', '主诉', '现病史', '不适', '疼痛', '发热', '咳嗽']
  for (const keyword of symptomsKeywords) {
    const index = text.indexOf(keyword)
    if (index !== -1) {
      const afterKeyword = text.substring(index + keyword.length)
      const lines = afterKeyword.split('\n')
      const firstLine = lines[0]?.trim()
      if (firstLine && firstLine.length > 0) {
        return firstLine.substring(0, 100) // 限制长度
      }
    }
  }
  return ''
}

const extractDiagnosis = (text: string): string => {
  const diagnosisKeywords = ['诊断', '初步诊断', '临床诊断', '确诊', '病情', '疾病']
  for (const keyword of diagnosisKeywords) {
    const index = text.indexOf(keyword)
    if (index !== -1) {
      const afterKeyword = text.substring(index + keyword.length)
      const lines = afterKeyword.split('\n')
      const firstLine = lines[0]?.trim()
      if (firstLine && firstLine.length > 0) {
        return firstLine.substring(0, 100) // 限制长度
      }
    }
  }
  return ''
}

const extractPrescription = (text: string): string => {
  const prescriptionKeywords = ['处方', '用药', '药物', '服用', '治疗', '药品']
  for (const keyword of prescriptionKeywords) {
    const index = text.indexOf(keyword)
    if (index !== -1) {
      const afterKeyword = text.substring(index + keyword.length)
      const lines = afterKeyword.split('\n')
      const relevantLines = lines.slice(0, 3).filter(line => line.trim().length > 0)
      if (relevantLines.length > 0) {
        return relevantLines.join('\n').substring(0, 200) // 限制长度
      }
    }
  }
  return ''
}

const extractNotes = (text: string): string => {
  const notesKeywords = ['注意事项', '注意', '建议', '叮嘱', '忌', '禁忌', '说明', '医嘱']
  for (const keyword of notesKeywords) {
    const index = text.indexOf(keyword)
    if (index !== -1) {
      const afterKeyword = text.substring(index + keyword.length)
      const lines = afterKeyword.split('\n')
      const firstLine = lines[0]?.trim()
      if (firstLine && firstLine.length > 0) {
        return firstLine.substring(0, 100) // 限制长度
      }
    }
  }
  return ''
}

const extractVisitDate = (text: string): string => {
  // 匹配各种日期格式
  const datePatterns = [
    /(\d{4}[-年]\d{1,2}[-月]\d{1,2}[日]?)/g,
    /(\d{4}\/\d{1,2}\/\d{1,2})/g,
    /(\d{4}\.\d{1,2}\.\d{1,2})/g
  ]
  
  for (const pattern of datePatterns) {
    const matches = text.match(pattern)
    if (matches && matches.length > 0) {
      // 转换为标准格式
      const dateStr = matches[0].replace(/[年月日]/g, '-').replace(/\//g, '-').replace(/\./g, '-')
      try {
        const date = new Date(dateStr)
        if (!isNaN(date.getTime())) {
          return date.toISOString().split('T')[0]
        }
      } catch (error) {
        // 忽略日期解析错误
      }
    }
  }
  return ''
}

const extractFollowUpDate = (text: string): string => {
  const followUpKeywords = ['复诊', '复查', '随访', '下次', '再诊']
  for (const keyword of followUpKeywords) {
    const index = text.indexOf(keyword)
    if (index !== -1) {
      const afterKeyword = text.substring(index, index + 50) // 在关键词后50个字符内查找日期
      return extractVisitDate(afterKeyword)
    }
  }
  return ''
}

// Get image with signed URL
app.get('/make-server-352565ad/images/:imageId', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const imageId = c.req.param('imageId')
    
    // Get image metadata
    const imageMetadata = await kvGetWithLog(`image:${user.id}:${imageId}`)
    if (!imageMetadata) {
      return c.json({ error: 'Image not found' }, 404)
    }
    
    const supabase = getSupabaseAdmin()
    
    // Create signed URL
    const { data: signedUrl, error } = await supabase.storage
      .from('make-352565ad-medical-images')
      .createSignedUrl(imageMetadata.fileName, 3600) // 1 hour expiry
    
    if (error) {
      console.error('Error creating signed URL:', error)
      return c.json({ error: 'Failed to create image URL' }, 500)
    }
    
    return c.json({
      url: signedUrl.signedUrl,
      metadata: imageMetadata
    })
    
  } catch (error) {
    console.error('Get image error:', error)
    return c.json({ error: 'Failed to get image' }, 500)
  }
})

// User registration
app.post('/make-server-352565ad/auth/signup', async (c) => {
  try {
    const { email, password, name } = await c.req.json()
    
    const supabase = getSupabaseAdmin()
    const { data, error } = await supabase.auth.admin.createUser({
      email,
      password,
      user_metadata: { name },
      // Automatically confirm the user's email since an email server hasn't been configured.
      email_confirm: true
    })
    
    if (error) {
      console.log('Signup error:', error)
      return c.json({ error: error.message }, 400)
    }
    
    // Create user profile in KV store
    await kvSetWithLog(`user:${data.user.id}`, {
      id: data.user.id,
      email,
      name,
      created_at: new Date().toISOString()
    })
    
    return c.json({ user: data.user })
  } catch (error) {
    console.log('Signup server error:', error)
    return c.json({ error: 'Internal server error during signup' }, 500)
  }
})

// Generate mock data with improved debugging
app.post('/make-server-352565ad/mock/generate', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('=== 🚀 开始生成测试数据 ===')
    console.log('👤 用户ID:', user.id)
    
    // Step 1: 检查并清理现有数据
    console.log('🧹 第1步: 检查现有数据...')
    const existingFamily = await kvGetByPrefixWithLog(`family:${user.id}:`)
    const existingRecords = await kvGetByPrefixWithLog(`record:${user.id}:`)
    const existingChats = await kvGetByPrefixWithLog(`chat:${user.id}:`)
    
    console.log('📊 现有数据统计:', {
      family: existingFamily.length,
      records: existingRecords.length,
      chats: existingChats.length
    })
    
    // 清理现有数据
    if (existingFamily.length > 0) {
      console.log('🗑️ 清理现有家庭成员数据...')
      for (const item of existingFamily) {
        await kvDelWithLog(item.key)
      }
    }
    
    if (existingRecords.length > 0) {
      console.log('🗑️ 清理现有医疗记录数据...')
      for (const item of existingRecords) {
        await kvDelWithLog(item.key)
      }
    }
    
    if (existingChats.length > 0) {
      console.log('🗑️ 清理现有对话记录数据...')
      for (const item of existingChats) {
        await kvDelWithLog(item.key)
      }
    }
    
    console.log('✅ 数据清理完成')
    
    // Step 2: 生成家庭成员数据
    console.log('👥 第2步: 生成家庭成员数据...')
    
    const familyMembers = [
      {
        id: crypto.randomUUID(),
        userId: user.id,
        name: '张建国',
        relationship: '本人',
        dateOfBirth: '1980-05-15',
        gender: '男',
        bloodType: 'A',
        allergies: '青霉素过敏',
        chronicConditions: '高血压',
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        name: '李梅',
        relationship: '配偶',
        dateOfBirth: '1985-08-20',
        gender: '女',
        bloodType: 'B',
        allergies: '花粉过敏',
        chronicConditions: '',
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        name: '张小明',
        relationship: '子女',
        dateOfBirth: '2010-03-10',
        gender: '男',
        bloodType: 'A',
        allergies: '海鲜过敏',
        chronicConditions: '',
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        name: '张淑华',
        relationship: '父母',
        dateOfBirth: '1955-12-05',
        gender: '女',
        bloodType: 'O',
        allergies: '',
        chronicConditions: '糖尿病，高血压',
        created_at: new Date().toISOString()
      }
    ]
    
    // 存储家庭成员数据
    let familySuccessCount = 0
    for (let i = 0; i < familyMembers.length; i++) {
      const member = familyMembers[i]
      const key = `family:${user.id}:${member.id}`
      console.log(`👤 存储家庭成员 ${i + 1}/${familyMembers.length}: ${member.name}`)
      
      const success = await kvSetWithLog(key, member)
      if (success) {
        familySuccessCount++
        
        // 验证存储
        const stored = await kvGetWithLog(key)
        if (stored) {
          console.log(`✅ 验证成功: ${member.name}`)
        } else {
          console.error(`❌ 验证失败: ${member.name}`)
        }
      } else {
        console.error(`❌ 存储失败: ${member.name}`)
      }
    }
    
    console.log(`👥 家庭成员数据生成完成: ${familySuccessCount}/${familyMembers.length}`)
    
    // Step 3: 生成医疗记录数据
    console.log('🏥 第3步: 生成医疗记录数据...')
    
    const medicalRecords = [
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[0].id,
        familyMemberName: familyMembers[0].name,
        visitDate: '2024-01-15',
        hospital: '北京协和医院',
        doctor: '王主任',
        department: '心血管内科',
        symptoms: '胸闷，气短，偶尔心慌',
        diagnosis: '高血压病2级，心律不齐',
        prescription: '硝苯地平缓释片 30mg 每日1次，美托洛尔 25mg 每日2次',
        notes: '注意低盐饮食，适量运动，定期监测血压',
        followUpDate: '2024-02-15',
        images: [],
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[1].id,
        familyMemberName: familyMembers[1].name,
        visitDate: '2024-02-20',
        hospital: '北京大学第一医院',
        doctor: '李医生',
        department: '妇科',
        symptoms: '月经不调，腰痛',
        diagnosis: '盆腔炎症',
        prescription: '左氧氟沙星 0.5g 每日1次，布洛芬 0.4g 每日2次',
        notes: '注意个人卫生，避免过度劳累',
        followUpDate: '2024-03-05',
        images: [],
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[2].id,
        familyMemberName: familyMembers[2].name,
        visitDate: '2024-03-10',
        hospital: '首都儿科研究所',
        doctor: '陈医生',
        department: '儿科',
        symptoms: '发热，咳嗽，流鼻涕',
        diagnosis: '上呼吸道感染',
        prescription: '小儿氨酚黄那敏颗粒 1袋 每日3次，阿莫西林颗粒 0.25g 每日3次',
        notes: '多喝水，注意休息，避免着凉',
        followUpDate: '',
        images: [],
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[3].id,
        familyMemberName: familyMembers[3].name,
        visitDate: '2024-02-28',
        hospital: '北京医院',
        doctor: '赵主任',
        department: '内分泌科',
        symptoms: '口干，多饮，体重下降',
        diagnosis: '2型糖尿病',
        prescription: '二甲双胍 0.5g 每日2次，格列美脲 1mg 每日1次',
        notes: '控制饮食，定期检测血糖，适量运动',
        followUpDate: '2024-03-28',
        images: [],
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[0].id,
        familyMemberName: familyMembers[0].name,
        visitDate: '2024-03-20',
        hospital: '北京友谊医院',
        doctor: '刘医生',
        department: '消化内科',
        symptoms: '腹痛，腹胀，恶心',
        diagnosis: '慢性胃炎',
        prescription: '奥美拉唑 20mg 每日2次，铝碳酸镁片 0.5g 每日3次',
        notes: '规律饮食，避免辛辣食物',
        followUpDate: '2024-04-20',
        images: [],
        created_at: new Date().toISOString()
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        familyMemberId: familyMembers[1].id,
        familyMemberName: familyMembers[1].name,
        visitDate: '2024-01-25',
        hospital: '北京朝阳医院',
        doctor: '张医生',
        department: '皮肤科',
        symptoms: '皮疹，瘙痒',
        diagnosis: '过敏性皮炎',
        prescription: '氯雷他定 10mg 每日1次，炉甘石洗剂 外用',
        notes: '避免接触过敏原，保持皮肤清洁',
        followUpDate: '',
        images: [],
        created_at: new Date().toISOString()
      }
    ]
    
    // 存储医疗记录数据
    let recordsSuccessCount = 0
    for (let i = 0; i < medicalRecords.length; i++) {
      const record = medicalRecords[i]
      const key = `record:${user.id}:${record.id}`
      console.log(`🏥 存储医疗记录 ${i + 1}/${medicalRecords.length}: ${record.familyMemberName} - ${record.diagnosis}`)
      
      const success = await kvSetWithLog(key, record)
      if (success) {
        recordsSuccessCount++
        
        // 验证存储
        const stored = await kvGetWithLog(key)
        if (stored) {
          console.log(`✅ 验证成功: ${record.familyMemberName} - ${record.diagnosis}`)
        } else {
          console.error(`❌ 验证失败: ${record.familyMemberName} - ${record.diagnosis}`)
        }
      } else {
        console.error(`❌ 存储失败: ${record.familyMemberName} - ${record.diagnosis}`)
      }
    }
    
    console.log(`🏥 医疗记录数据生成完成: ${recordsSuccessCount}/${medicalRecords.length}`)
    
    // Step 4: 生成AI对话记录
    console.log('🤖 第4步: 生成AI对话记录...')
    
    const chatHistory = [
      {
        id: crypto.randomUUID(),
        userId: user.id,
        question: '高血压患者可以吃阿司匹林吗？',
        answer: '阿司匹林对高血压患者通常是安全的，甚至可能有益。小剂量阿司匹林（75-100mg）常用于高血压患者的心血管保护。但是，使用前请咨询医生，因为：\n\n1. 可能与某些降压药相互作用\n2. 有出血风险，特别是胃肠道出血\n3. 需要评估个人的心血管风险\n4. 可能不适合有消化道疾病的患者\n\n建议在医生指导下使用。',
        timestamp: new Date(Date.now() - 86400000).toISOString() // 1 day ago
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        question: '小孩发烧38.5度需要立即就医吗？',
        answer: '儿童发烧38.5°C需要关注，是否立即就医取决于多个因素：\n\n立即就医的情况：\n• 3个月以下婴儿发烧\n• 伴有呼吸困难、持续呕吐\n• 精神状态很差，嗜睡或异常烦躁\n• 皮疹、脖子僵硬\n• 热性惊厥\n\n可先观察处理：\n• 3个月以上儿童，精神状态好\n• 能正常饮食和玩耍\n• 可用退烧药物（布洛芬或对乙酰氨基酚）\n• 多喝水，适当休息\n\n如果发烧持续超过3天或症状加重，应及时就医。',
        timestamp: new Date(Date.now() - 172800000).toISOString() // 2 days ago
      },
      {
        id: crypto.randomUUID(),
        userId: user.id,
        question: '糖尿病患者饮食有什么注意事项？',
        answer: '糖尿病患者饮食管理非常重要，以下是主要注意事项：\n\n主食控制：\n• 控制碳水化合物摄入量\n• 选择低GI（血糖指数）食物\n• 粗粮替代精白米面\n\n蛋白质：\n• 适量优质蛋白质（鱼肉、豆类）\n• 限制红肉摄入\n\n脂肪：\n• 选择健康脂肪（橄榄油、坚果）\n• 避免反式脂肪\n\n其他：\n• 多吃蔬菜，适量水果\n• 少盐少糖\n• 规律进餐，避免暴饮暴食\n• 戒烟限酒\n\n建议咨询营养师制定个人化饮食计划。',
        timestamp: new Date(Date.now() - 259200000).toISOString() // 3 days ago
      }
    ]
    
    // 存储对话记录数据
    let chatSuccessCount = 0
    for (let i = 0; i < chatHistory.length; i++) {
      const chat = chatHistory[i]
      const key = `chat:${user.id}:${chat.id}`
      console.log(`🤖 存储AI对话 ${i + 1}/${chatHistory.length}: ${chat.question.substring(0, 30)}...`)
      
      const success = await kvSetWithLog(key, chat)
      if (success) {
        chatSuccessCount++
        
        // 验证存储
        const stored = await kvGetWithLog(key)
        if (stored) {
          console.log(`✅ 验证成功: ${chat.question.substring(0, 30)}...`)
        } else {
          console.error(`❌ 验证失败: ${chat.question.substring(0, 30)}...`)
        }
      } else {
        console.error(`❌ 存储失败: ${chat.question.substring(0, 30)}...`)
      }
    }
    
    console.log(`🤖 AI对话记录生成完成: ${chatSuccessCount}/${chatHistory.length}`)
    
    // Step 5: 最终验证
    console.log('🔍 第5步: 最终数据验证...')
    
    // 等待1秒确保数据库操作完成
    await new Promise(resolve => setTimeout(resolve, 1000))
    
    const finalFamily = await kvGetByPrefixWithLog(`family:${user.id}:`)
    const finalRecords = await kvGetByPrefixWithLog(`record:${user.id}:`)
    const finalChats = await kvGetByPrefixWithLog(`chat:${user.id}:`)
    
    const finalCounts = {
      familyMembers: finalFamily.length,
      medicalRecords: finalRecords.length,
      chatHistory: finalChats.length
    }
    
    console.log('=== 📊 最终数据统计 ===')
    console.log('👥 家庭成员:', finalCounts.familyMembers)
    console.log('🏥 医疗记录:', finalCounts.medicalRecords)
    console.log('🤖 AI对话:', finalCounts.chatHistory)
    console.log('=== ✅ 测试数据生成完成 ===')
    
    // 检查是否所有数据都生成成功
    const isSuccess = finalCounts.familyMembers > 0 && finalCounts.medicalRecords > 0 && finalCounts.chatHistory > 0
    
    return c.json({
      success: isSuccess,
      message: isSuccess ? '测试数据生成成功' : '测试数据生成部分失败，请检查日志',
      data: {
        familyMembers: familyMembers.length,
        medicalRecords: medicalRecords.length,
        chatHistory: chatHistory.length
      },
      verification: finalCounts,
      details: {
        familyGenerated: familyMembers.length,
        familyStored: familySuccessCount,
        familyVerified: finalCounts.familyMembers,
        recordsGenerated: medicalRecords.length,
        recordsStored: recordsSuccessCount,
        recordsVerified: finalCounts.medicalRecords,
        chatsGenerated: chatHistory.length,
        chatsStored: chatSuccessCount,
        chatsVerified: finalCounts.chatHistory
      }
    })
    
  } catch (error) {
    console.error('=== ❌ 测试数据生成失败 ===')
    console.error('错误类型:', error.constructor.name)
    console.error('错误消息:', error.message)
    console.error('错误堆栈:', error.stack)
    return c.json({ 
      success: false,
      error: 'Failed to generate mock data',
      details: error.message 
    }, 500)
  }
})

// Clear all data with debugging
app.post('/make-server-352565ad/mock/clear', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('🧹 开始清除用户数据:', user.id)
    
    // Get all keys for the user
    const familyData = await kvGetByPrefixWithLog(`family:${user.id}:`)
    const recordData = await kvGetByPrefixWithLog(`record:${user.id}:`)
    const chatData = await kvGetByPrefixWithLog(`chat:${user.id}:`)
    const imageData = await kvGetByPrefixWithLog(`image:${user.id}:`)
    
    console.log('📊 待清除数据统计:', {
      family: familyData.length,
      records: recordData.length,
      chats: chatData.length,
      images: imageData.length
    })
    
    // Delete all data
    let deletedCounts = { familyMembers: 0, medicalRecords: 0, chatHistory: 0, images: 0 }
    
    for (const item of familyData) {
      if (await kvDelWithLog(item.key)) {
        deletedCounts.familyMembers++
      }
    }
    
    for (const item of recordData) {
      if (await kvDelWithLog(item.key)) {
        deletedCounts.medicalRecords++
      }
    }
    
    for (const item of chatData) {
      if (await kvDelWithLog(item.key)) {
        deletedCounts.chatHistory++
      }
    }
    
    for (const item of imageData) {
      if (await kvDelWithLog(item.key)) {
        deletedCounts.images++
      }
    }
    
    console.log('✅ 数据清除完成:', deletedCounts)
    
    return c.json({
      message: '所有数据已清除',
      deleted: deletedCounts
    })
    
  } catch (error) {
    console.error('Clear data error:', error)
    return c.json({ error: 'Failed to clear data' }, 500)
  }
})

// Family members endpoints
app.get('/make-server-352565ad/family', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('📖 加载家庭成员，用户:', user.id)
    const familyData = await kvGetByPrefixWithLog(`family:${user.id}:`)
    const members = familyData.map(item => item.value).filter(Boolean)
    console.log(`✅ 找到 ${members.length} 个家庭成员`)
    
    return c.json({ members })
  } catch (error) {
    console.error('Get family members error:', error)
    return c.json({ error: 'Failed to get family members' }, 500)
  }
})

app.post('/make-server-352565ad/family/add', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const memberData = await c.req.json()
    
    const newMember = {
      id: crypto.randomUUID(),
      userId: user.id,
      ...memberData,
      created_at: new Date().toISOString()
    }
    
    const success = await kvSetWithLog(`family:${user.id}:${newMember.id}`, newMember)
    
    if (success) {
      return c.json({ member: newMember })
    } else {
      return c.json({ error: 'Failed to save family member' }, 500)
    }
  } catch (error) {
    console.error('Add family member error:', error)
    return c.json({ error: 'Failed to add family member' }, 500)
  }
})

// Medical records endpoints
app.get('/make-server-352565ad/records', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('📖 加载医疗记录，用户:', user.id)
    const recordsData = await kvGetByPrefixWithLog(`record:${user.id}:`)
    const records = recordsData.map(item => item.value).filter(Boolean)
    console.log(`✅ 找到 ${records.length} 条医疗记录`)
    
    // Sort by visit date (newest first) with null checks
    records.sort((a, b) => {
      if (!a || !b) return 0
      if (!a.visitDate || !b.visitDate) return 0
      try {
        const dateA = new Date(a.visitDate)
        const dateB = new Date(b.visitDate)
        if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) return 0
        return dateB.getTime() - dateA.getTime()
      } catch (error) {
        console.error('Error sorting records by date:', error)
        return 0
      }
    })
    
    return c.json({ records })
  } catch (error) {
    console.error('Get medical records error:', error)
    return c.json({ error: 'Failed to get medical records' }, 500)
  }
})

app.post('/make-server-352565ad/records/add', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const recordData = await c.req.json()
    
    const newRecord = {
      id: crypto.randomUUID(),
      userId: user.id,
      ...recordData,
      created_at: new Date().toISOString()
    }
    
    const success = await kvSetWithLog(`record:${user.id}:${newRecord.id}`, newRecord)
    
    if (success) {
      return c.json({ record: newRecord })
    } else {
      return c.json({ error: 'Failed to save medical record' }, 500)
    }
  } catch (error) {
    console.error('Add medical record error:', error)
    return c.json({ error: 'Failed to add medical record' }, 500)
  }
})

app.put('/make-server-352565ad/records/:recordId', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const recordId = c.req.param('recordId')
    const recordData = await c.req.json()
    
    // Get existing record
    const existingRecord = await kvGetWithLog(`record:${user.id}:${recordId}`)
    if (!existingRecord) {
      return c.json({ error: 'Record not found' }, 404)
    }
    
    const updatedRecord = {
      ...existingRecord,
      ...recordData,
      updated_at: new Date().toISOString()
    }
    
    const success = await kvSetWithLog(`record:${user.id}:${recordId}`, updatedRecord)
    
    if (success) {
      return c.json({ record: updatedRecord })
    } else {
      return c.json({ error: 'Failed to update medical record' }, 500)
    }
  } catch (error) {
    console.error('Update medical record error:', error)
    return c.json({ error: 'Failed to update medical record' }, 500)
  }
})

// AI assistant endpoints
app.get('/make-server-352565ad/ai/history', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('📖 加载AI对话历史，用户:', user.id)
    const chatData = await kvGetByPrefixWithLog(`chat:${user.id}:`)
    const history = chatData.map(item => item.value).filter(Boolean)
    console.log(`✅ 找到 ${history.length} 条对话记录`)
    
    // Sort by timestamp (newest first) with null checks
    history.sort((a, b) => {
      if (!a || !b) return 0
      if (!a.timestamp || !b.timestamp) return 0
      try {
        const dateA = new Date(a.timestamp)
        const dateB = new Date(b.timestamp)
        if (isNaN(dateA.getTime()) || isNaN(dateB.getTime())) return 0
        return dateB.getTime() - dateA.getTime()
      } catch (error) {
        console.error('Error sorting chat history by timestamp:', error)
        return 0
      }
    })
    
    return c.json({ history })
  } catch (error) {
    console.error('Get chat history error:', error)
    return c.json({ error: 'Failed to get chat history' }, 500)
  }
})

app.post('/make-server-352565ad/ai/ask', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    const { question, context } = await c.req.json()
    
    const apiKey = Deno.env.get('ALIBABA_CLOUD_API_KEY')
    if (!apiKey) {
      // Fallback response
      const fallbackAnswer = `AI服务当前不可用，但我可以提供一些一般性建议：\n\n对于您的健康问题，建议：\n1. 如有严重症状，请立即就医\n2. 按时服药，遵医嘱\n3. 保持良好的生活习惯\n4. 定期体检和复查\n\n请注意：此建议仅供参考，具体治疗方案请咨询专业医生。`
      
      return c.json({ answer: fallbackAnswer })
    }
    
    const response = await fetch('https://dashscope.aliyuncs.com/api/v1/services/aigc/text-generation/generation', {
      method: 'POST',
      headers: {
        'Authorization': `Bearer ${apiKey}`,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        model: 'qwen-plus',
        input: {
          messages: [
            {
              role: 'system',
              content: '你是一个专业的健康咨询助手。请基于医学知识回答用户的健康问题，但要提醒用户这些建议仅供参考，具体治疗请咨询专业医生。回答要准确、实用，并且要通俗易懂。'
            },
            {
              role: 'user',
              content: `用户背景：${context}\n\n问题：${question}`
            }
          ]
        },
        parameters: {
          temperature: 0.7,
          max_tokens: 1000
        }
      })
    })
    
    if (!response.ok) {
      console.error('AI API failed:', response.status)
      
      // Fallback response
      const fallbackAnswer = `AI服务当前不可用，但我可以提供一些一般性建议：\n\n对于您的问题："${question}"\n\n建议：\n1. 如有严重症状，请立即就医\n2. 按时服药，遵医嘱\n3. 保持良好的生活习惯\n4. 定期体检和复查\n\n请注意：此建议仅供参考，具体治疗方案请咨询专业医生。`
      
      return c.json({ answer: fallbackAnswer })
    }
    
    const result = await response.json()
    const answer = result.output?.text || 'AI服务暂时不可用，请稍后再试。'
    
    // Store the conversation
    const chatRecord = {
      id: crypto.randomUUID(),
      userId: user.id,
      question,
      answer,
      timestamp: new Date().toISOString()
    }
    
    await kvSetWithLog(`chat:${user.id}:${chatRecord.id}`, chatRecord)
    
    return c.json({ answer })
    
  } catch (error) {
    console.error('AI ask error:', error)
    return c.json({ error: 'AI服务出现问题' }, 500)
  }
})

// Stats endpoint
app.get('/make-server-352565ad/stats', async (c) => {
  try {
    const { user, error: authError } = await requireAuth(c.req.raw)
    if (authError) return c.json({ error: authError }, 401)
    
    console.log('📊 加载统计数据，用户:', user.id)
    
    // Get all data
    const familyData = await kvGetByPrefixWithLog(`family:${user.id}:`)
    const recordsData = await kvGetByPrefixWithLog(`record:${user.id}:`)
    
    const familyMembers = familyData.map(item => item.value).filter(Boolean)
    const records = recordsData.map(item => item.value).filter(Boolean)
    
    console.log('📊 统计原始数据:', {
      familyDataLength: familyData.length,
      recordsDataLength: recordsData.length,
      filteredFamilyMembers: familyMembers.length,
      filteredRecords: records.length
    })
    
    // Calculate stats
    const totalFamilyMembers = familyMembers.length
    const totalRecords = records.length
    
    console.log('📊 计算总数:', {
      totalFamilyMembers,
      totalRecords
    })
    
    // Recent visits (last 30 days) with null checks
    const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    const recentVisits = records.filter(record => {
      if (!record || !record.visitDate) return false
      try {
        const visitDate = new Date(record.visitDate)
        return visitDate >= thirtyDaysAgo && !isNaN(visitDate.getTime())
      } catch (error) {
        console.error('Invalid visitDate:', record.visitDate, error)
        return false
      }
    }).length
    
    console.log('📊 近期就诊计算:', recentVisits)
    
    // Common symptoms with null checks
    const symptomsCount: Record<string, number> = {}
    records.forEach(record => {
      if (!record || !record.symptoms) return
      try {
        const symptoms = record.symptoms.split(/[，,、]/)
        symptoms.forEach(symptom => {
          const cleaned = symptom.trim()
          if (cleaned) {
            symptomsCount[cleaned] = (symptomsCount[cleaned] || 0) + 1
          }
        })
      } catch (error) {
        console.error('Error processing symptoms for record:', record.id, error)
      }
    })
    
    console.log('📊 症状统计:', Object.keys(symptomsCount).length)
    
    const stats = {
      totalFamilyMembers,
      totalRecords,
      recentVisits,
      commonSymptoms: symptomsCount
    }
    
    console.log('📊 最终统计结果:', stats)
    
    return c.json({ stats })
  } catch (error) {
    console.error('Get stats error:', error)
    return c.json({ error: 'Failed to get stats' }, 500)
  }
})

Deno.serve(app.fetch)