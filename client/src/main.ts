import { SceneManager } from './core/SceneManager';
import { EventBus } from './core/EventBus';
import { MainMenu } from './ui/MainMenu';
import { AvatarLoader } from './avatar/AvatarLoader';
import { BoneAttacher } from './avatar/BoneAttacher';
import { AccessoryManager } from './avatar/AccessoryManager';
import { AvatarCustomizer } from './avatar/AvatarCustomizer';
import { AvatarCustomizePanel } from './ui/AvatarCustomizePanel';
import { RoomScene } from './room/RoomScene';
import { IsometricCamera } from './room/IsometricCamera';
import { FurnitureManager } from './room/FurnitureManager';
import { FurniturePlacer } from './room/FurniturePlacer';
import { FurniturePanel } from './ui/FurniturePanel';
import { LoadingScreen } from './ui/LoadingScreen';
import { CharacterController } from './room/CharacterController';

type AppScene = 'avatar' | 'room';

class App {
  private sceneManager: SceneManager;
  private eventBus: EventBus;
  private currentScene: AppScene = 'avatar';

  // 角色系统
  private avatarLoader: AvatarLoader;
  private boneAttacher!: BoneAttacher;
  private accessoryManager!: AccessoryManager;
  private avatarCustomizer!: AvatarCustomizer;

  // 房间系统
  private roomScene!: RoomScene;
  private isometricCamera!: IsometricCamera;
  private furnitureManager!: FurnitureManager;
  private furniturePlacer!: FurniturePlacer;
  private characterController!: CharacterController;

  // UI
  private mainMenu!: MainMenu;
  private avatarPanel!: AvatarCustomizePanel;
  private furniturePanel!: FurniturePanel;
  private loadingScreen: LoadingScreen;

  constructor() {
    const canvas = document.getElementById('canvas3d') as HTMLCanvasElement;
    const uiRoot = document.getElementById('ui-root') as HTMLDivElement;

    this.eventBus = new EventBus();
    this.sceneManager = new SceneManager(canvas);
    this.avatarLoader = new AvatarLoader(this.sceneManager);
    this.loadingScreen = new LoadingScreen(uiRoot);

    this.init(uiRoot);
  }

  private async init(uiRoot: HTMLDivElement) {
    this.loadingScreen.show('加载中...');

    // 初始化角色系统
    await this.avatarLoader.loadModel('/models/base/stickman.glb');
    this.boneAttacher = new BoneAttacher(this.avatarLoader);
    this.accessoryManager = new AccessoryManager(this.boneAttacher, this.eventBus);
    this.avatarCustomizer = new AvatarCustomizer(this.accessoryManager, this.avatarLoader, this.eventBus);

    // 初始化房间系统
    this.roomScene = new RoomScene();
    this.isometricCamera = new IsometricCamera();
    this.furnitureManager = new FurnitureManager(this.roomScene);
    this.furniturePlacer = new FurniturePlacer(
      this.sceneManager, this.roomScene, this.furnitureManager
    );
    this.characterController = new CharacterController(this.avatarLoader, this.roomScene);

    // 初始化 UI
    this.mainMenu = new MainMenu(uiRoot, this.eventBus);
    this.avatarPanel = new AvatarCustomizePanel(uiRoot, this.accessoryManager, this.avatarCustomizer, this.eventBus);
    this.furniturePanel = new FurniturePanel(uiRoot, this.furnitureManager, this.furniturePlacer, this.eventBus);

    // 监听场景切换
    this.eventBus.on('scene:switch', (scene: AppScene) => {
      this.switchScene(scene);
    });

    // 默认进入角色定制场景
    this.switchScene('avatar');
    this.loadingScreen.hide();

    // 开始渲染循环
    this.sceneManager.start();
  }

  private switchScene(scene: AppScene) {
    this.currentScene = scene;

    if (scene === 'avatar') {
      this.sceneManager.setAvatarMode(this.avatarLoader);
      this.avatarPanel.show();
      this.furniturePanel.hide();
      this.furniturePlacer.disable();
      this.characterController.disable();
    } else {
      this.sceneManager.setRoomMode(this.roomScene, this.isometricCamera, this.avatarLoader);
      this.avatarPanel.hide();
      this.furniturePanel.show();
      this.furniturePlacer.enable();
      this.characterController.enable();
      // 将角色控制器的 update 加入渲染循环
      this.sceneManager.onUpdate((dt) => this.characterController.update(dt));
    }

    this.eventBus.emit('scene:changed', scene);
  }
}

// 启动应用
new App();
