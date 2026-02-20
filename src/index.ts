/// <reference types="npm:@webgpu/types" />
import { encodePNG } from '@img/png'
import { wgslShaderCode } from '@app/Template.ts'

/**
 * Generate WGSL shaders for wallpapers.
 * @description Handles procedural WebGPU based shader generation pipelines.
 */
export default class WGSLGenerator {
  /**
   * Process WebGPU pipeline to PNG.
   * @description Manages internal shader creation and binary PNG export.
   * @param templateName - Target shader template identifier
   * @param canvasWidth - Desired image width pixels
   * @param canvasHeight - Desired image height pixels
   * @param outputDirectory - Destination folder path
   * @param outputFilename - Target filename string
   * @returns Completion promise of image generation
   * @throws {Error} When WebGPU is not supported
   */
  public static async generate(
    templateName: keyof typeof wgslShaderCode,
    canvasWidth: number,
    canvasHeight: number,
    outputDirectory: string,
    outputFilename: string
  ): Promise<void> {
    const gpuAdapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' })
    if (!gpuAdapter) {
      throw new Error('WebGPU is not supported')
    }
    const gpuDevice = await gpuAdapter.requestDevice()
    const renderTargetTexture = gpuDevice.createTexture({
      size: { width: canvasWidth, height: canvasHeight, depthOrArrayLayers: 1 },
      format: 'rgba8unorm',
      usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC
    })
    const bytesPerPixel = 4
    const unpaddedBytesPerRow = canvasWidth * bytesPerPixel
    const copyAlignmentBytes = 256
    const paddedBytesPerRow = Math.ceil(unpaddedBytesPerRow / copyAlignmentBytes) *
      copyAlignmentBytes
    const maxStorageBufferSize = paddedBytesPerRow * canvasHeight
    const cpuReadBuffer = gpuDevice.createBuffer({
      size: maxStorageBufferSize,
      usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ
    })
    const gpuShaderModule = gpuDevice.createShaderModule({
      code: wgslShaderCode[templateName](canvasWidth, canvasHeight)
    })
    const renderPipeline = gpuDevice.createRenderPipeline({
      layout: 'auto',
      vertex: {
        module: gpuShaderModule,
        entryPoint: 'vertexShaderMain'
      },
      fragment: {
        module: gpuShaderModule,
        entryPoint: 'fragmentShaderMain',
        targets: [{ format: 'rgba8unorm' }]
      },
      primitive: {
        topology: 'triangle-list'
      }
    })
    const commandEncoder = gpuDevice.createCommandEncoder()
    const renderPassEncoder = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view: renderTargetTexture.createView(),
          clearValue: { r: 0, g: 0, b: 0, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store'
        }
      ]
    })
    renderPassEncoder.setPipeline(renderPipeline)
    renderPassEncoder.draw(6)
    renderPassEncoder.end()
    commandEncoder.copyTextureToBuffer(
      { texture: renderTargetTexture },
      { buffer: cpuReadBuffer, bytesPerRow: paddedBytesPerRow, rowsPerImage: canvasHeight },
      { width: canvasWidth, height: canvasHeight, depthOrArrayLayers: 1 }
    )
    gpuDevice.queue.submit([commandEncoder.finish()])
    await cpuReadBuffer.mapAsync(GPUMapMode.READ)
    const mappedArrayBuffer = cpuReadBuffer.getMappedRange()
    const rawPaddedView = new Uint8Array(mappedArrayBuffer)
    const cleanUnpaddedPixels = new Uint8Array(canvasWidth * canvasHeight * bytesPerPixel)
    for (let rowNumerator = 0; rowNumerator < canvasHeight; rowNumerator++) {
      const gpuRowStartOffset = rowNumerator * paddedBytesPerRow
      const cpuRowStartOffset = rowNumerator * unpaddedBytesPerRow
      const validPixelData = rawPaddedView.subarray(
        gpuRowStartOffset,
        gpuRowStartOffset + unpaddedBytesPerRow
      )
      cleanUnpaddedPixels.set(validPixelData, cpuRowStartOffset)
    }
    cpuReadBuffer.unmap()
    gpuDevice.destroy()
    const pngBinaryData = await encodePNG(cleanUnpaddedPixels, {
      width: canvasWidth,
      height: canvasHeight,
      compression: 0,
      filter: 0,
      interlace: 0
    })
    await Deno.mkdir(outputDirectory, { recursive: true })
    await Deno.writeFile(`${outputDirectory}/${outputFilename}`, pngBinaryData)
  }
}
