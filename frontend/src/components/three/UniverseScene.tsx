import { useMemo, useRef, useState } from 'react'
import { Canvas } from '@react-three/fiber'
import { Html, Line, OrbitControls, Sparkles } from '@react-three/drei'
import * as THREE from 'three'
import type { Customer, RiskBand } from '../../lib/api'
import { percent, riskColor } from '../../lib/format'

interface PositionedCustomer {
  customer: Customer
  position: [number, number, number]
}

const RISK_ORDER: RiskBand[] = ['low', 'medium', 'high']

function clusterLayout(customers: Customer[]) {
  const segmentNames = Array.from(new Set(customers.map((c) => c.segment_name ?? 'Unassigned'))).sort()
  const clusters = segmentNames.map((name, segmentIndex) => {
    const angle = (segmentIndex / Math.max(segmentNames.length, 1)) * Math.PI * 2 + Math.PI / 6
    const center: [number, number, number] = [
      Math.cos(angle) * 5.1,
      0,
      Math.sin(angle) * 5.1,
    ]
    return { name, center, angle, customers: [] as PositionedCustomer[] }
  })

  customers.forEach((customer) => {
    const name = customer.segment_name ?? 'Unassigned'
    const cluster = clusters.find((item) => item.name === name) ?? clusters[0]
    const localIndex = cluster.customers.length
    const localAngle = localIndex * 2.399963 + cluster.angle
    const localRadius = 0.45 + Math.sqrt(localIndex + 1) * 0.44
    const position: [number, number, number] = [
      cluster.center[0] + Math.cos(localAngle) * localRadius,
      Math.sin(localIndex * 1.7) * 0.85 + 0.15,
      cluster.center[2] + Math.sin(localAngle) * localRadius,
    ]
    cluster.customers.push({ customer, position })
  })

  const links: Array<{ points: [number, number, number][]; color: string }> = []
  clusters.forEach((cluster) => {
    cluster.customers.forEach((entry, index) => {
      if (index < cluster.customers.length - 1 && index % 2 === 0) {
        links.push({
          points: [entry.position, cluster.customers[index + 1].position],
          color: '#C7AA8B',
        })
      }
    })
  })

  return { clusters, links }
}

function CustomerSphere({
  entry,
  selected,
  dimmed,
  onSelect,
  onHover,
}: {
  entry: PositionedCustomer
  selected: boolean
  dimmed: boolean
  onSelect: (customer: Customer | null) => void
  onHover: (customer: Customer | null) => void
}) {
  const { customer, position } = entry
  const radius = selected ? 0.2 : 0.105 + customer.predicted_probability * 0.045
  const color = riskColor(customer.risk_band)
  return (
    <group position={position}>
      <mesh
        scale={selected ? 1.3 : 1}
        onClick={(event) => {
          event.stopPropagation()
          onSelect(customer)
        }}
        onPointerOver={(event) => {
          event.stopPropagation()
          document.body.style.cursor = 'pointer'
          onHover(customer)
        }}
        onPointerOut={() => {
          document.body.style.cursor = 'auto'
          onHover(null)
        }}
      >
        <sphereGeometry args={[radius, 20, 20]} />
        <meshStandardMaterial
          color={color}
          roughness={0.3}
          metalness={0.1}
          transparent
          opacity={dimmed ? 0.13 : 1}
          emissive={customer.risk_band === 'high' ? color : '#000000'}
          emissiveIntensity={customer.risk_band === 'high' ? 0.35 : 0}
        />
      </mesh>
      {selected && (
        <mesh rotation={[Math.PI / 2, 0, 0]}>
          <torusGeometry args={[radius + 0.11, 0.012, 8, 48]} />
          <meshBasicMaterial color="#493629" transparent opacity={0.8} />
        </mesh>
      )}
      {customer.risk_band === 'high' && !dimmed && (
        <mesh>
          <sphereGeometry args={[radius * 2.1, 16, 16]} />
          <meshBasicMaterial color={color} transparent opacity={0.07} />
        </mesh>
      )}
    </group>
  )
}

function Scene({
  customers,
  selectedID,
  filter,
  onSelect,
  showLabels,
}: {
  customers: Customer[]
  selectedID: string | null
  filter: RiskBand | 'all'
  onSelect: (customer: Customer | null) => void
  showLabels: boolean
}) {
  const [hovered, setHovered] = useState<Customer | null>(null)
  const { clusters, links } = useMemo(() => clusterLayout(customers), [customers])
  const group = useRef<THREE.Group>(null)
  const handleHover = (customer: Customer | null) => setHovered(customer)

  return (
    <>
      <ambientLight intensity={0.9} color="#FFF9EF" />
      <directionalLight position={[6, 10, 6]} intensity={1.3} color="#FFE8CD" />
      <pointLight position={[-6, 4, -4]} intensity={0.6} color="#C7AA8B" />
      <fog attach="fog" args={['#FAF8F3', 16, 30]} />

      <group ref={group}>
        {clusters.map((cluster) => (
          <group key={cluster.name}>
            <mesh position={[cluster.center[0], -0.45, cluster.center[2]]} rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[2.5, 2.53, 80]} />
              <meshBasicMaterial color="#96745A" transparent opacity={0.18} side={THREE.DoubleSide} />
            </mesh>
            <mesh position={[cluster.center[0], -0.44, cluster.center[2]]} rotation={[-Math.PI / 2, 0, 0]}>
              <circleGeometry args={[2.49, 64]} />
              <meshBasicMaterial color="#E8DDCE" transparent opacity={0.08} side={THREE.DoubleSide} />
            </mesh>
            {showLabels && (
              <Html
                position={[cluster.center[0], -1.35, cluster.center[2]]}
                center
                distanceFactor={15}
                style={{ pointerEvents: 'none' }}
              >
                <div className="whitespace-nowrap rounded-full border border-espresso/10 bg-cream/85 px-2.5 py-1 text-[9px] font-semibold uppercase tracking-[0.12em] text-espresso/75 backdrop-blur">
                  {cluster.name}
                </div>
              </Html>
            )}
          </group>
        ))}

        {links.map((link, index) => (
          <Line
            key={`link-${index}`}
            points={link.points}
            color={link.color}
            lineWidth={0.5}
            transparent
            opacity={0.16}
          />
        ))}

        {clusters.flatMap((cluster) =>
          cluster.customers.map((entry) => {
            const dimmed =
              (filter !== 'all' && entry.customer.risk_band !== filter) ||
              (selectedID !== null && selectedID !== entry.customer.customerID)
            return (
              <CustomerSphere
                key={entry.customer.customerID}
                entry={entry}
                selected={selectedID === entry.customer.customerID}
                dimmed={selectedID !== null ? dimmed && selectedID !== entry.customer.customerID : dimmed}
                onSelect={onSelect}
                onHover={handleHover}
              />
            )
          }),
        )}

        {hovered && (
          <Html
            position={[
              ...(clusters
                .flatMap((cluster) => cluster.customers)
                .find((entry) => entry.customer.customerID === hovered.customerID)?.position ?? [0, 0, 0]),
            ] as [number, number, number]}
            center
            distanceFactor={11}
            style={{ pointerEvents: 'none', transform: 'translateY(-28px)' }}
          >
            <div className="min-w-[150px] rounded-xl border border-espresso/10 bg-cream/95 px-3 py-2 shadow-lift backdrop-blur">
              <p className="font-mono text-[9px] font-semibold text-espresso">{hovered.customerID}</p>
              <p className="mt-0.5 text-[9px] text-muted">{hovered.segment_name}</p>
              <div className="mt-1.5 flex items-center justify-between gap-3">
                <span className="text-[9px] text-muted">Risk</span>
                <span className="text-[11px] font-semibold" style={{ color: riskColor(hovered.risk_band) }}>
                  {percent(hovered.predicted_probability)}
                </span>
              </div>
            </div>
          </Html>
        )}
      </group>

      <Sparkles count={36} scale={[15, 7, 15]} size={1.1} speed={0.14} color="#C7AA8B" opacity={0.45} />
      <OrbitControls
        enablePan={false}
        enableDamping
        dampingFactor={0.07}
        autoRotate={!selectedID}
        autoRotateSpeed={0.35}
        minDistance={7}
        maxDistance={22}
        minPolarAngle={0.6}
        maxPolarAngle={Math.PI / 2.05}
      />
    </>
  )
}

export default function UniverseScene({
  customers,
  selectedID,
  filter,
  onSelect,
  showLabels,
  mobile,
}: {
  customers: Customer[]
  selectedID: string | null
  filter: RiskBand | 'all'
  onSelect: (customer: Customer | null) => void
  showLabels: boolean
  mobile: boolean
}) {
  return (
    <Canvas
      camera={{ position: mobile ? [0, 4.6, 13.5] : [0, 4.2, 12.5], fov: 44 }}
      dpr={[1, mobile ? 1.25 : 1.5]}
      gl={{
        antialias: true,
        alpha: true,
        preserveDrawingBuffer: true,
        powerPreference: 'default',
        failIfMajorPerformanceCaveat: false,
      }}
      style={{ width: '100%', height: '100%', background: 'transparent' }}
      onPointerMissed={() => onSelect(null)}
    >
      <Scene
        customers={customers}
        selectedID={selectedID}
        filter={filter}
        onSelect={onSelect}
        showLabels={showLabels}
      />
    </Canvas>
  )
}

export { RISK_ORDER }
