/** Shared WGSL math functions for shader templates. */
const commonMathWgsl = `
  fn hashToOne(inputPoint: vec2<f32>) -> f32 {
    var processVector = fract(inputPoint * vec2<f32>(123.34, 456.21));
    processVector += dot(processVector, processVector + 45.32);
    return fract(processVector.x * processVector.y);
  }
  fn hashToTwo(inputPoint: vec2<f32>) -> vec2<f32> {
    var processVector = fract(vec3<f32>(inputPoint.xyx) * vec3<f32>(0.1031, 0.1030, 0.0973));
    processVector += dot(processVector, processVector.yzx + 33.33);
    return fract((processVector.xx + processVector.yz) * processVector.zy);
  }
  fn smoothNoise(inputPoint: vec2<f32>) -> f32 {
    let constantStep = vec2<f32>(1.0, 0.0);
    let floorVector = floor(inputPoint);
    let fractVector = fract(inputPoint);
    let smoothFactor = fractVector * fractVector * (3.0 - 2.0 * fractVector);
    return mix(
      mix(hashToOne(floorVector), hashToOne(floorVector + constantStep.xy), smoothFactor.x),
      mix(hashToOne(floorVector + constantStep.yx), hashToOne(floorVector + constantStep.xx), smoothFactor.x),
      smoothFactor.y
    );
  }
`
/** Shared WGSL vertex shader entry point. */
const sharedVertexWgsl = `
  @vertex
  fn vertexShaderMain(@builtin(vertex_index) vertexIndex: u32) -> @builtin(position) vec4<f32> {
    let vertexPositions = array<vec2<f32>, 6>(
      vec2<f32>(-1.0, -1.0),
      vec2<f32>( 1.0, -1.0),
      vec2<f32>(-1.0,  1.0),
      vec2<f32>(-1.0,  1.0),
      vec2<f32>( 1.0, -1.0),
      vec2<f32>( 1.0,  1.0)
    );
    let currentPosition = vertexPositions[vertexIndex];
    return vec4<f32>(currentPosition.x, currentPosition.y, 0.0, 1.0);
  }
`

/**
 * Available WGSL shader template collection.
 * @description Contains shader logic for various celestial environments.
 */
export const wgslShaderCode = {
  /**
   * Render procedural aurora borealis effect.
   * @description Simulates northern lights using multi-layered noise algorithms.
   * @param canvasWidth - Image width in pixels
   * @param canvasHeight - Image height in pixels
   * @returns Generated WGSL shader code string
   */
  auroraBorealis: (canvasWidth: number, canvasHeight: number): string => `
      ${commonMathWgsl}
      fn fractalBrownianMotion(inputPoint: vec2<f32>) -> f32 {
        var totalNoise = 0.0;
        var amplitudeValue = 0.5;
        var stateVector = inputPoint;
        let rotationMatrix = mat2x2<f32>(0.8, -0.6, 0.6, 0.8);
        for(var loopIndex = 0; loopIndex < 6; loopIndex++) {
          totalNoise += smoothNoise(stateVector) * amplitudeValue;
          stateVector = rotationMatrix * stateVector * 2.1;
          amplitudeValue *= 0.5;
        }
        return totalNoise;
      }
      fn drawStarLayer(uvCoordinates: vec2<f32>, gridScale: f32, starDensity: f32) -> vec3<f32> {
        let gridCoordinates = uvCoordinates * gridScale;
        let gridIdentifier = floor(gridCoordinates);
        let gridUvCoordinates = fract(gridCoordinates) - 0.5;
        let randomValue = hashToOne(gridIdentifier);
        if (randomValue > starDensity) {
          return vec3<f32>(0.0);
        }
        let starOffsetVector = hashToTwo(gridIdentifier) - 0.5;
        let distanceToCenter = length(gridUvCoordinates - starOffsetVector * 0.8);
        let starBrightness = max(0.0, 1.0 - (distanceToCenter * 20.0));
        let starCore = pow(starBrightness, 15.0) * 2.5;
        let starGlow = pow(starBrightness, 1.5) * 0.5;
        return vec3<f32>(1.0) * (starCore + starGlow) * (0.5 + 0.5 * randomValue);
      }
      ${sharedVertexWgsl}
      @fragment
      fn fragmentShaderMain(@builtin(position) pixelCoordinates: vec4<f32>) -> @location(0) vec4<f32> {
        let screenResolution = vec2<f32>(${canvasWidth}.0, ${canvasHeight}.0);
        let uvCoordinates = pixelCoordinates.xy / screenResolution;
        let aspectCorrectedUv = vec2<f32>(uvCoordinates.x * (screenResolution.x / screenResolution.y), uvCoordinates.y);
        let topColor = vec3<f32>(0.005, 0.01, 0.02);
        let bottomColor = vec3<f32>(0.02, 0.04, 0.08);
        var finalPixelColor = mix(bottomColor, topColor, pow(uvCoordinates.y, 0.8));
        finalPixelColor += drawStarLayer(aspectCorrectedUv, 300.0, 0.95) * 0.4;
        finalPixelColor += drawStarLayer(aspectCorrectedUv + vec2<f32>(1.2, 3.4), 150.0, 0.4) * 0.6;
        let warpedUvX = aspectCorrectedUv.x * 1.5 + fractalBrownianMotion(aspectCorrectedUv * 2.0 + vec2<f32>(1.0, 2.0)) * 1.2;
        let auroraWarp = vec2<f32>(warpedUvX, aspectCorrectedUv.y * 2.5);
        let noiseValue = fractalBrownianMotion(auroraWarp);
        let primaryGlow = vec3<f32>(0.1, 0.9, 0.4);
        let secondaryGlow = vec3<f32>(0.3, 0.2, 0.9);
        let auroraColor = mix(primaryGlow, secondaryGlow, fractalBrownianMotion(aspectCorrectedUv * 4.0));
        let verticalMask = smoothstep(0.1, 0.4, uvCoordinates.y) * (1.0 - smoothstep(0.6, 0.95, uvCoordinates.y));
        let intensityValue = pow(smoothstep(0.3, 0.8, noiseValue), 2.0) * 1.8;
        finalPixelColor += auroraColor * intensityValue * verticalMask;
        finalPixelColor = vec3<f32>(1.0) - exp(-finalPixelColor * 1.8);
        return vec4<f32>(finalPixelColor, 1.0);
      }
    `,

  /**
   * Render procedural deep night sky.
   * @description Generates nebulae with multi-density layers of stars.
   * @param canvasWidth - Image width in pixels
   * @param canvasHeight - Image height in pixels
   * @returns Generated WGSL shader code string
   */
  nightSky: (canvasWidth: number, canvasHeight: number): string => `
      ${commonMathWgsl}
      fn fractalBrownianMotion(inputPoint: vec2<f32>) -> f32 {
        var totalNoise = 0.0;
        var amplitudeValue = 0.5;
        var stateVector = inputPoint;
        for(var loopIndex = 0; loopIndex < 6; loopIndex++) {
          totalNoise += smoothNoise(stateVector) * amplitudeValue;
          stateVector = mat2x2<f32>(0.8, -0.6, 0.6, 0.8) * stateVector * 2.0;
          amplitudeValue *= 0.5;
        }
        return totalNoise;
      }
      fn drawStarLayer(uvCoordinates: vec2<f32>, gridScale: f32, starDensity: f32) -> vec3<f32> {
        let gridCoordinates = uvCoordinates * gridScale;
        let gridIdentifier = floor(gridCoordinates);
        let gridUvCoordinates = fract(gridCoordinates) - 0.5;
        let randomValue = hashToOne(gridIdentifier);
        if (randomValue > starDensity) {
          return vec3<f32>(0.0);
        }
        let starOffsetVector = hashToTwo(gridIdentifier) - 0.5;
        let distanceToCenter = length(gridUvCoordinates - starOffsetVector * 0.8);
        let starBrightness = max(0.0, 1.0 - (distanceToCenter * 20.0));
        let starCoreValue = pow(starBrightness, 15.0) * 2.5;
        let starGlowValue = pow(starBrightness, 1.5) * 0.5;
        let colorHashValue = hashToOne(gridIdentifier + vec2<f32>(123.4, 567.8));
        var starColorVector = vec3<f32>(1.0);
        if (colorHashValue > 0.8) {
          starColorVector = vec3<f32>(0.6, 0.8, 1.0);
        } else if (colorHashValue < 0.2) {
          starColorVector = vec3<f32>(1.0, 0.9, 0.7);
        }
        let flickerValue = 0.5 + 0.5 * randomValue;
        return starColorVector * (starCoreValue + starGlowValue) * flickerValue;
      }
      ${sharedVertexWgsl}
      @fragment
      fn fragmentShaderMain(@builtin(position) pixelCoordinates: vec4<f32>) -> @location(0) vec4<f32> {
        let screenResolution = vec2<f32>(${canvasWidth}.0, ${canvasHeight}.0);
        let uvCoordinates = pixelCoordinates.xy / screenResolution;
        let aspectCorrectedUv = vec2<f32>(uvCoordinates.x * (screenResolution.x / screenResolution.y), uvCoordinates.y);
        let bottomColor = vec3<f32>(0.08, 0.02, 0.15);
        let topColor = vec3<f32>(0.01, 0.01, 0.03);
        let skyCurveFactor = pow(uvCoordinates.y, 1.2);
        var finalPixelColor = mix(bottomColor, topColor, skyCurveFactor);
        let rotatedUvCoordinates = mat2x2<f32>(0.866, -0.5, 0.5, 0.866) * (aspectCorrectedUv * 2.0);
        let nebulaNoiseValue = fractalBrownianMotion(rotatedUvCoordinates + vec2<f32>(10.0, 5.0));
        let milkyWayPathMask = smoothstep(1.5, 0.0, abs(rotatedUvCoordinates.y - 0.5));
        let firstNebulaColor = vec3<f32>(0.6, 0.1, 0.8);
        let secondNebulaColor = vec3<f32>(0.1, 0.5, 0.9);
        let rawNebulaColor = mix(firstNebulaColor, secondNebulaColor, fractalBrownianMotion(rotatedUvCoordinates * 2.0));
        finalPixelColor += rawNebulaColor * pow(nebulaNoiseValue, 2.5) * milkyWayPathMask * 0.85;
        finalPixelColor += drawStarLayer(aspectCorrectedUv, 250.0, 0.85) * 0.5;
        finalPixelColor += drawStarLayer(aspectCorrectedUv + vec2<f32>(5.4, 2.7), 120.0, 0.5);
        finalPixelColor += drawStarLayer(aspectCorrectedUv + vec2<f32>(1.9, 8.4), 60.0, 0.15) * 1.5;
        finalPixelColor = vec3<f32>(1.0) - exp(-finalPixelColor * 1.5);
        return vec4<f32>(finalPixelColor, 1.0);
      }
    `
}
