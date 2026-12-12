import { useMemo, useRef } from 'react'
import { Canvas, useFrame } from '@react-three/fiber'
import { Line, MeshDistortMaterial, Sparkles } from '@react-three/drei'
import * as THREE from 'three'

const RISK_COLORS = ['#C7AA8B', '#96745A', '#B46A4F']

interface OrbitSphere {
  position: [number, number, number]
  radius: number
  color: string
  speed: number
  phase: number
}

function buildSpheres(mobile: boolean): OrbitSphere[] {
  const rings = mobile
    ? [
        { count: 5, radius: 2.3, y: 0.2 },
        { count: 4, radius: 3.25, y: -0.3 },
      ]
    : [
        { count: 7, radius: 2.25, y: 0.15 },
        { count: 6, radius: 3.15, y: -0.25 },
        { count: 5, radius: 4.0, y: 0.4 },
      ]
  const spheres: OrbitSphere[] = []
  rings.forEach((ring, ringIndex) => {
    for (let index = 0; index < ring.count; index += 1) {
      const angle = (index / ring.count) * Math.PI * 2 + ringIndex * 0.55
      const radius = ring.radius + ((index * 7) % 5) * 0.075
      spheres.push({
        position: [
          Math.cos(angle) * radius,
          ring.y + Math.sin(angle * 2 + ringIndex) * 0.55,
          Math.sin(angle) * radius,
        ],
        radius: 0.1 + ((index + ringIndex) % 3) * 0.03,
        color: RISK_COLORS[(index + ringIndex) % RISK_COLORS.length],
        speed: 0.5 + ((index * 3) % 4) * 0.12,
        phase: angle,
      })
    }
  })
  return spheres
}

function OrbitingSphere({ data }: { data: OrbitSphere }) {
  const ref = useRef<THREE.Mesh>(null)
  useFrame(({ clock }) => {
    if (!ref.current) return
    ref.current.position.y = data.position[1] + Math.sin(clock.elapsedTime * data.speed + data.phase) * 0.12
  })
  return (
    <mesh ref={ref} position={data.position} castShadow>
      <sphereGeometry args={[data.radius, 24, 24]} />
      <meshStandardMaterial
        color={data.color}
        roughness={0.32}
        metalness={0.08}
        emissive={data.color}
        emissiveIntensity={0.04}
      />
    </mesh>
  )
}

function Scene({ mobile }: { mobile: boolean }) {
  const group = useRef<THREE.Group>(null)
  const spheres = useMemo(() => buildSpheres(mobile), [mobile])
  const orbitLines = useMemo(() => {
    const lines: Array<{ points: [number, number, number][]; opacity: number }> = []
    const rings = mobile ? [2.3, 3.25] : [2.25, 3.15, 4.0]
    rings.forEach((radius, ringIndex) => {
      const points: [number, number, number][] = []
      for (let index = 0; index <= 72; index += 1) {
        const angle = (index / 72) * Math.PI * 2
        points.push([
          Math.cos(angle) * radius,
          (ringIndex === 0 ? 0.15 : ringIndex === 1 ? -0.25 : 0.4) + Math.sin(angle * 2 + ringIndex) * 0.55,
          Math.sin(angle) * radius,
        ])
      }
      lines.push({ points, opacity: 0.12 })
    })
    return lines
  }, [mobile])

  useFrame(({ clock, pointer, camera }) => {
    if (group.current) {
      group.current.rotation.y = clock.elapsedTime * 0.045
      group.current.rotation.x = Math.sin(clock.elapsedTime * 0.12) * 0.045
    }
    camera.position.x += (pointer.x * 0.55 - camera.position.x) * 0.035
    camera.position.y += (0.3 + pointer.y * 0.28 - camera.position.y) * 0.035
    camera.lookAt(0, 0, 0)
  })

  return (
    <>
      <ambientLight intensity={0.85} color="#FFF7EC" />
      <directionalLight position={[5, 7, 5]} intensity={1.5} color="#FFE8CD" />
      <directionalLight position={[-5, -3, 2]} intensity={0.5} color="#E8DDCE" />
      <pointLight position={[0, 2, 4]} intensity={0.8} color="#C7AA8B" />

      <group ref={group} scale={mobile ? 0.86 : 1}>
        <mesh>
          <sphereGeometry args={[1.18, 64, 64]} />
          <MeshDistortMaterial
            color="#493629"
            roughness={0.38}
            metalness={0.18}
            distort={0.16}
            speed={1.1}
          />
        </mesh>
        <mesh rotation={[Math.PI / 2.3, 0.3, 0]}>
          <torusGeometry args={[1.62, 0.016, 12, 160]} />
          <meshBasicMaterial color="#C7AA8B" transparent opacity={0.65} />
        </mesh>
        <mesh rotation={[Math.PI / 2.3, 0.3, 0]}>
          <torusGeometry args={[1.95, 0.008, 8, 160]} />
          <meshBasicMaterial color="#96745A" transparent opacity={0.4} />
        </mesh>

        {orbitLines.map((line, index) => (
          <Line
            key={`orbit-${index}`}
            points={line.points}
            color="#96745A"
            lineWidth={0.7}
            transparent
            opacity={line.opacity}
          />
        ))}

        {spheres.map((sphere, index) => (
          <group key={index}>
            <Line
              points={[[0, 0, 0], sphere.position]}
              color={sphere.color}
              lineWidth={0.6}
              transparent
              opacity={0.14}
            />
            <OrbitingSphere data={sphere} />
          </group>
        ))}
      </group>

      <Sparkles
        count={mobile ? 28 : 60}
        scale={[10, 6, 8]}
        size={1.4}
        speed={0.18}
        color="#C7AA8B"
        opacity={0.5}
      />
    </>
  )
}

export default function HeroScene({ mobile = false }: { mobile?: boolean }) {
  return (
    <Canvas
      camera={{ position: [0, 0.3, 8.6], fov: 40 }}
      dpr={[1, 1.5]}
      gl={{
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      }}
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      data-testid="hero-canvas"
    >
      <Scene mobile={mobile} />
    </Canvas>
  )
}
