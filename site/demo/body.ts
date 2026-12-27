// The human body in everyday words: written by hand for this page, from no terminology. Each line is a part of the line
// above it that stands further out; the letter is its type.
import type { GraphEdge, GraphNode } from "@coding_doc/sveltekg";

const TYPES = {
  s: "system",
  o: "organ",
  p: "part",
  b: "bone",
  m: "muscle",
  v: "vessel",
  n: "nerve",
} as const;

const PARTS = `
s Body
  s Skeleton
    b Skull
      b Forehead bone
      b Cheekbone
      b Upper jaw
      b Lower jaw
      b Teeth
    b Spine
      b Neck vertebrae
      b Chest vertebrae
      b Lower back vertebrae
      b Tailbone
    b Rib cage
      b Breastbone
      b Ribs
    b Shoulder girdle
      b Collarbone
      b Shoulder blade
    b Arm bones
      b Upper arm bone
      b Radius
      b Ulna
      b Wrist bones
      b Finger bones
    b Pelvis
      b Hip bone
      b Sacrum
    b Leg bones
      b Thigh bone
      b Kneecap
      b Shinbone
      b Calf bone
      b Ankle bones
      b Heel bone
      b Toe bones
  s Muscles
    m Head muscles
      m Chewing muscle
      m Smiling muscle
      m Eyelid muscle
    m Trunk muscles
      m Diaphragm
      m Chest muscle
      m Belly muscles
      m Back muscles
      m Rib muscles
    m Arm muscles
      m Shoulder muscle
      m Biceps
      m Triceps
      m Grip muscles
    m Leg muscles
      m Buttock muscle
      m Thigh muscle
      m Hamstrings
      m Calf muscle
  s Circulation
    o Heart
      p Left atrium
      p Right atrium
      p Left ventricle
      p Right ventricle
      p Heart valves
      p Pacemaker of the heart
    v Arteries
      v Aorta
      v Neck artery
      v Heart arteries
      v Lung artery
      v Arm artery
      v Kidney artery
      v Leg artery
    v Veins
      v Upper hollow vein
      v Lower hollow vein
      v Neck vein
      v Lung veins
      v Portal vein
      v Kidney vein
      v Leg vein
    v Capillaries
    p Blood
      p Red blood cells
      p White blood cells
      p Platelets
      p Plasma
  s Breathing
    o Nose
      p Nostrils
      p Sinuses
    o Throat
    o Voice box
      p Vocal cords
    o Windpipe
    o Lungs
      p Left lung
      p Right lung
      p Airways
      p Air sacs
  s Digestion
    o Mouth
      p Lips
      p Tongue
      p Gums
      p Salivary glands
    o Gullet
    o Stomach
      p Stomach entrance
      p Stomach outlet
      p Stomach lining
    o Small bowel
      p Duodenum
      p Jejunum
      p Ileum
    o Large bowel
      p Appendix
      p Colon
      p Rectum
    o Liver
      p Left lobe
      p Right lobe
    o Gallbladder
      p Bile duct
    o Pancreas
  s Nervous system
    o Brain
      p Cerebrum
      p Cerebellum
      p Brain stem
      p Hypothalamus
      p Hippocampus
    o Spinal cord
    n Nerves
      n Optic nerve
      n Hearing nerve
      n Smell nerve
      n Face nerve
      n Wandering nerve
      n Diaphragm nerve
      n Arm nerves
      n Sciatic nerve
  s Senses
    o Eye
      p Cornea
      p Iris
      p Pupil
      p Lens
      p Retina
    o Ear
      p Eardrum
      p Hammer, anvil and stirrup
      p Cochlea
      p Balance organ
    p Taste buds
    p Smell cells
    p Touch cells
  s Skin and hair
    o Skin
      p Outer skin
      p Inner skin
      p Fat layer
    p Hair
    p Nails
    p Sweat glands
  s Water balance
    o Kidneys
      p Kidney filters
      p Kidney pelvis
    o Ureters
    o Bladder
    o Urethra
  s Hormones
    o Pituitary gland
    o Thyroid
    o Adrenal glands
    o Pineal gland
    p Islet cells
  s Defence
    o Spleen
    o Thymus
    o Tonsils
    p Lymph nodes
    p Bone marrow
`;

const RELATIONS = `
Lung artery > supplies > Lungs
Heart arteries > supplies > Heart
Neck artery > supplies > Brain
Arm artery > supplies > Arm muscles
Kidney artery > supplies > Kidneys
Leg artery > supplies > Leg muscles
Aorta > supplies > Arteries
Lung veins > drains > Lungs
Neck vein > drains > Brain
Portal vein > drains > Small bowel
Kidney vein > drains > Kidneys
Leg vein > drains > Leg muscles
Optic nerve > serves > Eye
Hearing nerve > serves > Ear
Smell nerve > serves > Nose
Face nerve > serves > Smiling muscle
Wandering nerve > serves > Heart
Wandering nerve > serves > Stomach
Diaphragm nerve > serves > Diaphragm
Arm nerves > serves > Arm muscles
Sciatic nerve > serves > Leg muscles
Bone marrow > makes > Blood
Liver > makes > Plasma
Pituitary gland > steers > Thyroid
Pituitary gland > steers > Adrenal glands
Hypothalamus > steers > Pituitary gland
Pancreas > serves > Duodenum
Bile duct > serves > Duodenum
Islet cells > lies in > Pancreas
Taste buds > lies in > Tongue
Smell cells > lies in > Nose
Touch cells > lies in > Skin
Bone marrow > lies in > Hip bone
`;

const lines = (text: string) => text.split("\n").filter(Boolean);

export const nodes: GraphNode[] = [];
export const edges: GraphEdge[] = [];

const above: string[] = [];
for (const line of lines(PARTS)) {
  const depth = line.search(/\S/) / 2;
  const type = TYPES[line.trim()[0] as keyof typeof TYPES];
  const label = line.trim().slice(2);
  nodes.push({ id: label, label, type });
  if (depth > 0)
    edges.push({ source: label, target: above[depth - 1], type: "part of" });
  above[depth] = label;
}
for (const line of lines(RELATIONS)) {
  const [source, type, target] = line.split(" > ");
  edges.push({ source, target, type });
}
