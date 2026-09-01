import { useRef, useState } from 'react'
import { PanResponder, StyleSheet, Text, View } from 'react-native'
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl'
import { Asset } from 'expo-asset'
import { PanoramaFlat } from './PanoramaFlat'
import { fonts, radius, spacing } from '@/lib/theme'
import type { Theme } from '@/lib/theme'
import { useTheme, useThemedStyles } from '@/lib/ThemeContext'
import { useI18n } from '@/lib/i18n'

/**
 * A perspective-correct 360° viewer.
 *
 * One full-screen quad, and a fragment shader does the projection: for each
 * pixel it builds a view ray from the current yaw and pitch, converts that
 * direction to spherical coordinates, and samples the equirectangular photo
 * there. No sphere mesh, no scene graph, one dependency.
 *
 * Every failure mode in this file shows up as a black rectangle rather than an
 * exception — an unlinked program, an incomplete texture, an image the driver
 * declined to decode. So the checks below are not defensive padding: they are
 * the only way any of it is visible. If the render still comes out blank, the
 * component says so and hands over to the flat viewer rather than leaving a
 * black hole on the page.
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
  float scale = tan(fov * 0.5);
  vec3 ray = normalize(vec3(uv.x * aspect * scale, uv.y * scale, -1.0));

  float cp = cos(pitch), sp = sin(pitch);
  ray = vec3(ray.x, ray.y * cp - ray.z * sp, ray.y * sp + ray.z * cp);

  float cy = cos(yaw), sy = sin(yaw);
  ray = vec3(ray.x * cy + ray.z * sy, ray.y, -ray.x * sy + ray.z * cy);

  float u = atan(ray.x, -ray.z) / (2.0 * PI) + 0.5;
  float v = acos(clamp(ray.y, -1.0, 1.0)) / PI;

  gl_FragColor = texture2D(panorama, vec2(u, v));
}
`

const FOV = 1.2
const MAX_PITCH = Math.PI / 2 - 0.05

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
  const styles = useThemedStyles(makeStyles)
  const { t: tr } = useI18n()
  const [failure, setFailure] = useState<string | null>(null)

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
        // tracks the finger. FOV is vertical; the horizontal one depends on the
        // frame's shape.
        const aspect = viewSize.current.width / viewSize.current.height
        const horizontalFov = 2 * Math.atan(aspect * Math.tan(FOV / 2))

        // Added, not subtracted: a larger yaw samples further left, so adding
        // on a rightward drag makes the scene follow the finger.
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

      // Linking can fail after both shaders compile cleanly, and useProgram
      // then does nothing at all — drawing black with no error.
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        throw new Error(gl.getProgramInfoLog(program) ?? 'Shader program failed to link')
      }
      gl.useProgram(program)

      const buffer = gl.createBuffer()
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
      gl.bufferData(
        gl.ARRAY_BUFFER,
        new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
        gl.STATIC_DRAW,
      )
      const positionLocation = gl.getAttribLocation(program, 'position')
      if (positionLocation < 0) throw new Error('The shader lost its position attribute')
      gl.enableVertexAttribArray(positionLocation)
      gl.vertexAttribPointer(positionLocation, 2, gl.FLOAT, false, 0, 0)

      const asset = Asset.fromURI(url)
      await asset.downloadAsync()
      if (!asset.localUri) throw new Error('The panorama image could not be downloaded')

      const maxTextureSize = gl.getParameter(gl.MAX_TEXTURE_SIZE) as number
      if (
        asset.width &&
        asset.height &&
        (asset.width > maxTextureSize || asset.height > maxTextureSize)
      ) {
        throw new Error(
          `Panorama is ${asset.width}×${asset.height}, over this device's ${maxTextureSize}px texture limit`,
        )
      }

      const texture = gl.createTexture()
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, texture)

      // Drain anything queued from earlier calls so the check below reports
      // this upload rather than a stale flag.
      while (gl.getError() !== gl.NO_ERROR) {
        /* discard */
      }

      // expo-gl extends texImage2D to take an Expo Asset and decode it
      // natively. Called directly rather than through a saved reference, since
      // that overload is installed on the context object itself.
      ;(
        gl as unknown as { texImage2D: (...args: unknown[]) => void }
      ).texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, asset)

      const uploadError = gl.getError()
      if (uploadError !== gl.NO_ERROR) {
        throw new Error(`Image upload rejected by the graphics driver (code ${uploadError})`)
      }

      /*
       * CLAMP_TO_EDGE on both axes, no mipmaps. WebGL 1 calls a texture
       * incomplete — and samples it as pure black — if its dimensions are not
       * powers of two and it uses REPEAT or a mipmapped filter. Panoramas keep
       * their source aspect ratio, so most are not powers of two.
       *
       * Nothing is lost: u comes from atan2 and is already bounded to [0,1].
       */
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)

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

      let checked = false

      const render = () => {
        gl.uniform1f(uniforms.yaw, yaw.current)
        gl.uniform1f(uniforms.pitch, pitch.current)
        gl.drawArrays(gl.TRIANGLES, 0, 6)

        /*
         * Read the frame back once and confirm something was actually drawn.
         *
         * This is the only reliable way to catch a texture that uploaded
         * without complaint but decoded to nothing — the driver reports
         * success and every sample comes back as opaque black. Rather than
         * leaving a black rectangle, fall back to the flat viewer, which needs
         * no GL at all.
         */
        if (!checked) {
          checked = true
          const sample = new Uint8Array(4 * 16)
          gl.readPixels(
            Math.floor(gl.drawingBufferWidth / 2) - 2,
            Math.floor(gl.drawingBufferHeight / 2) - 2,
            4,
            4,
            gl.RGBA,
            gl.UNSIGNED_BYTE,
            sample,
          )
          const litPixels = sample.some((channel, index) => index % 4 !== 3 && channel > 8)
          if (!litPixels) {
            setFailure(
              `The image loaded (${asset.width ?? '?'}×${asset.height ?? '?'}) but rendered blank on this device's graphics driver.`,
            )
            return
          }
        }

        gl.endFrameEXP()
        requestAnimationFrame(render)
      }
      render()
    } catch (caught) {
      setFailure(caught instanceof Error ? caught.message : 'The 360° view could not start.')
    }
  }

  // Something in the GL path failed. The flat viewer needs no GL and always
  // shows the photo, so degrade to it rather than showing nothing.
  if (failure) {
    return (
      <View>
        <PanoramaFlat url={url} />
        <Text style={styles.notice}>Simple view — {failure}</Text>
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
      <GLView
        key={url}
        style={StyleSheet.absoluteFill}
        onContextCreate={onContextCreate}
      />
      <View style={styles.hint} pointerEvents="none">
        <Text style={styles.hintText}>{tr('dragToLookAround')}</Text>
      </View>
    </View>
  )
}

const makeStyles = (t: Theme) => StyleSheet.create({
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
  hintText: { fontFamily: fonts.body, fontSize: 12, color: t.colors.onBrand },
  notice: {
    fontFamily: fonts.body,
    fontSize: 11,
    lineHeight: 15,
    color: t.colors.textMuted,
    marginTop: spacing.sm,
  },
})
