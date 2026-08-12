import { useEffect, useRef, useState } from 'react'
import { PanResponder, StyleSheet, Text, View } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Asset } from 'expo-asset'
import { colors, fonts, radius, spacing } from '@/lib/theme'

/**
 * A perspective-correct 360° viewer.
 *
 * Rather than building a sphere mesh, this draws one full-screen quad and lets
 * a fragment shader do the projection: for each pixel it constructs a view ray
 * from the current yaw and pitch, converts that direction to spherical
 * coordinates, and samples the equirectangular photo there. That is the whole
 * of the maths, and it means no geometry, no scene graph, and no three.js —
 * one dependency (expo-gl) instead of three, and nothing that can break when
 * a rendering library changes its API.
 */

const VERTEX_SHADER = `
attribute vec2 position;
varying vec2 uv;
void main() {
  uv = position;
  gl_Position = vec4(position, 0.0, 1.0);
}
`

const FRAGMENT_SHADER = `
precision highp float;
varying vec2 uv;

uniform sampler2D panorama;
uniform float yaw;
uniform float pitch;
uniform float aspect;
uniform float fov;

const float PI = 3.14159265359;

void main() {
  // Screen position -> a ray leaving the eye, with the field of view setting
  // how much of the sphere fits across the viewport.
  float scale = tan(fov * 0.5);
  vec3 ray = normalize(vec3(uv.x * aspect * scale, uv.y * scale, -1.0));

  // Rotate the ray by pitch (about X) then yaw (about Y).
  float cp = cos(pitch), sp = sin(pitch);
  ray = vec3(ray.x, ray.y * cp - ray.z * sp, ray.y * sp + ray.z * cp);

  float cy = cos(yaw), sy = sin(yaw);
  ray = vec3(ray.x * cy + ray.z * sy, ray.y, -ray.x * sy + ray.z * cy);

  // Direction -> equirectangular texture coordinates.
  float u = atan(ray.x, -ray.z) / (2.0 * PI) + 0.5;
  float v = acos(clamp(ray.y, -1.0, 1.0)) / PI;

  gl_FragColor = texture2D(panorama, vec2(u, v));
}
`

const FOV = 1.2 // radians, about 69 degrees — close to a phone camera
const MAX_PITCH = Math.PI / 2 - 0.05 // stop just short of the poles, which smear

function compile(gl: ExpoWebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type)!
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? 'Shader failed to compile')
  }
  return shader
}

export function PanoramaGL({ url }: { url: string }) {
  const [error, setError] = useState<string | null>(null)

  // Held in refs, not state: these change on every touch move and must not
  // re-render React 60 times a second — the GL loop reads them directly.
  const yaw = useRef(0)
  const pitch = useRef(0)
  const lastTouch = useRef({ x: 0, y: 0 })
  const viewSize = useRef({ width: 1, height: 1 })

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderGrant: (event) => {
        lastTouch.current = {
          x: event.nativeEvent.locationX,
          y: event.nativeEvent.locationY,
        }
      },
      onPanResponderMove: (event) => {
        const { locationX, locationY } = event.nativeEvent
        const dx = locationX - lastTouch.current.x
        const dy = locationY - lastTouch.current.y
        lastTouch.current = { x: locationX, y: locationY }

        // Rotate by exactly the angle the dragged pixels subtend, so the scene
        // tracks the finger one to one. FOV is the vertical field of view; the
        // horizontal one depends on the frame's shape, and using FOV for both
        // would make sideways drags run ahead of the finger on a wide frame.
        const aspect = viewSize.current.width / viewSize.current.height
        const horizontalFov = 2 * Math.atan(aspect * Math.tan(FOV / 2))

        // Yaw is added, not subtracted: in this projection a larger yaw samples
        // further left, so adding it on a rightward drag makes the scene follow
        // the finger. Subtracting would turn the view the way the finger moves,
        // which reads as dragging a map rather than looking around.
        yaw.current += (dx / viewSize.current.width) * horizontalFov
        pitch.current = Math.max(
          -MAX_PITCH,
          Math.min(MAX_PITCH, pitch.current + (dy / viewSize.current.height) * FOV),
        )
      },
    }),
  ).current

  async function onContextCreate(gl: ExpoWebGLRenderingContext) {
    try {
      const program = gl.createProgram()!
      gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, VERTEX_SHADER))
      gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, FRAGMENT_SHADER))
      gl.linkProgram(program)
      gl.useProgram(program)

      // Two triangles covering clip space.
      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      )
      const positionLocation = gl.getAttribLocation(program, 'position')
      gl.enableVertexAttribArray(positionLocation)
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

      // expo-gl accepts an Expo Asset directly here, which is how a remote
      // image becomes a texture without decoding it in JavaScript.
      const asset = Asset.fromURI(url)
      await asset.downloadAsync()

      // Panoramas are stored at up to 4096px wide. Most Android devices allow
      // at least that, but older ones cap at 2048 — and exceeding the cap is
      // another failure that shows as black rather than raising anything.
      const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
      if (
        asset.width &&
        asset.height &&
        (asset.width > maxTextureSize || asset.height > maxTextureSize)
      ) {
        throw new Error(
          `This panorama is ${asset.width}×${asset.height}, larger than this device can display (${maxTextureSize}px limit). Re-upload it at a smaller size.`,
        )
      }

      const texture = gl.createTexture()
      gl.bindTexture(gl.TEXTURE_2D, texture)

      // expo-gl extends texImage2D to accept an Expo Asset, uploading the
      // decoded image natively. The standard WebGL signature has no such
      // overload, so the call is cast rather than the asset — casting the
      // asset to TexImageSource would claim it is something it is not.
      const uploadTexture = gl.texImage2D as unknown as (
        target: number,
        level: number,
        internalformat: number,
        format: number,
        type: number,
        source: unknown,
      ) => void

      uploadTexture.call(
        gl,
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        asset,
      )
      /*
       * CLAMP_TO_EDGE on both axes, and no mipmaps.
       *
       * This is not a preference — it is what WebGL 1 requires. A texture
       * whose dimensions are not powers of two is "incomplete" if it uses
       * REPEAT or a mipmapped filter, and an incomplete texture samples as
       * solid black with no error raised. Panoramas keep their source aspect
       * ratio through compression, so a 3840x1920 photo stays 3840x1920 and
       * would render black.
       *
       * Horizontal wrapping is not lost by this: `u` comes out of atan2, so it
       * is already bounded to [0,1] and never asks to wrap.
       */
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

      // Nothing above reports failure by throwing, so ask explicitly rather
      // than shipping another silent black rectangle.
      const uploadError = gl.getError()
      if (uploadError !== gl.NO_ERROR) {
        throw new Error(
          `The panorama image could not be loaded onto the graphics card (GL error ${uploadError}).`,
        )
      }

      const uniforms = {
        panorama: gl.getUniformLocation(program, 'panorama'),
        yaw: gl.getUniformLocation(program, 'yaw'),
        pitch: gl.getUniformLocation(program, 'pitch'),
        aspect: gl.getUniformLocation(program, 'aspect'),
        fov: gl.getUniformLocation(program, 'fov'),
      }

      gl.uniform1i(uniforms.panorama, 0)
      gl.uniform1f(uniforms.fov, FOV)
      gl.uniform1f(uniforms.aspect, gl.drawingBufferWidth / gl.drawingBufferHeight)
      gl.viewport(0, 0, gl.drawingBufferWidth, gl.drawingBufferHeight)

      const render = () => {
        gl.uniform1f(uniforms.yaw, yaw.current)
        gl.uniform1f(uniforms.pitch, pitch.current)
        gl.drawArrays(gl.TRIANGLES, 0, 6)
        gl.endFrameEXP()
        requestAnimationFrame(render)
      }
      render()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'The 360° view could not start.')
    }
  }

  useEffect(() => {
    // A changed URL needs a fresh GL context; remounting via key is handled by
    // the parent, so nothing to do here beyond resetting the view angles.
    yaw.current = 0
    pitch.current = 0
  }, [url])

  if (error) {
    return (
      <View style={styles.failed}>
        <Text style={styles.failedText}>{error}</Text>
      </View>
    )
  }

  return (
    <View
      style={styles.frame}
      onLayout={(event) => {
        viewSize.current = {
          width: event.nativeEvent.layout.width,
          height: event.nativeEvent.layout.height,
        }
      }}
      {...panResponder.panHandlers}
    >
      <GLView style={StyleSheet.absoluteFill} onContextCreate={onContextCreate} />
      <View style={styles.hint} pointerEvents="none">
        <Text style={styles.hintText}>Drag to look around</Text>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  frame: {
    height: 260,
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: '#000',
  },
  hint: {
    position: 'absolute',
    bottom: spacing.md,
    alignSelf: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
  },
  hintText: { fontFamily: fonts.body, fontSize: 12, color: colors.white },
  failed: {
    height: 260,
    borderRadius: radius.lg,
    backgroundColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  failedText: {
    fontFamily: fonts.body,
    fontSize: 13,
    color: colors.muted,
    textAlign: 'center',
  },
})
