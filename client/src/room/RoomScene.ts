import * as THREE from 'three';

export class RoomScene {
  private roomGroup = new THREE.Group();
  private floorMesh!: THREE.Mesh;
  private backWallMesh!: THREE.Mesh;
  private leftWallMesh!: THREE.Mesh;
  private size: number;

  constructor(size = 8) {
    this.size = size;
    this.createRoom();
  }

  private createRoom() {
    const s = this.size;

    // 材质
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x8b7355,
      roughness: 0.7,
      metalness: 0.0,
    });

    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xd4c5a9,
      roughness: 0.9,
      metalness: 0.0,
    });

    // 地板：XZ 平面
    const floorGeom = new THREE.PlaneGeometry(s, s);
    this.floorMesh = new THREE.Mesh(floorGeom, floorMat);
    this.floorMesh.rotation.x = -Math.PI / 2;
    this.floorMesh.receiveShadow = true;
    this.floorMesh.userData.isFloor = true;

    // 后墙：面向正 Z 方向
    const backWallGeom = new THREE.PlaneGeometry(s, s);
    this.backWallMesh = new THREE.Mesh(backWallGeom, wallMat);
    this.backWallMesh.position.set(0, s / 2, -s / 2);
    this.backWallMesh.receiveShadow = true;

    // 左墙：面向正 X 方向
    const leftWallGeom = new THREE.PlaneGeometry(s, s);
    this.leftWallMesh = new THREE.Mesh(leftWallGeom, wallMat);
    this.leftWallMesh.rotation.y = Math.PI / 2;
    this.leftWallMesh.position.set(-s / 2, s / 2, 0);
    this.leftWallMesh.receiveShadow = true;

    // 墙角装饰线
    const edgeMat = new THREE.LineBasicMaterial({ color: 0x999999 });

    // 左墙与后墙的交线
    const cornerLine = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-s / 2, 0, -s / 2),
      new THREE.Vector3(-s / 2, s, -s / 2),
    ]);
    const corner = new THREE.Line(cornerLine, edgeMat);

    // 左墙底边
    const leftBottomLine = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-s / 2, 0, -s / 2),
      new THREE.Vector3(-s / 2, 0, s / 2),
    ]);
    const leftBottom = new THREE.Line(leftBottomLine, edgeMat);

    // 后墙底边
    const backBottomLine = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(-s / 2, 0, -s / 2),
      new THREE.Vector3(s / 2, 0, -s / 2),
    ]);
    const backBottom = new THREE.Line(backBottomLine, edgeMat);

    this.roomGroup.add(
      this.floorMesh,
      this.backWallMesh,
      this.leftWallMesh,
      corner,
      leftBottom,
      backBottom,
    );
  }

  getGroup(): THREE.Group {
    return this.roomGroup;
  }

  getFloor(): THREE.Mesh {
    return this.floorMesh;
  }

  getSize(): number {
    return this.size;
  }

  /** 设置墙面颜色 */
  setWallColor(color: number) {
    (this.backWallMesh.material as THREE.MeshStandardMaterial).color.setHex(color);
    (this.leftWallMesh.material as THREE.MeshStandardMaterial).color.setHex(color);
  }

  /** 设置地板颜色 */
  setFloorColor(color: number) {
    (this.floorMesh.material as THREE.MeshStandardMaterial).color.setHex(color);
  }
}
