import { Vec3 } from 'vec3';
import * as skills from '../../agent/library/skills.js';
import * as world from '../../agent/library/world.js';
import * as mc from '../../utils/mcdata.js';
import { writeFileSync, readFileSync, mkdirSync, existsSync } from 'fs';

export class PluginInstance {
    constructor(agent) {
        this.agent = agent;
        this.prompt = "";
        this.plansInserted = ""
        this.bot = agent.bot;
        this.FILE_PATH = './src/plugins/CollaborativeBuilding/data.json';
        this.HOUSE_PLAN_PATH = './src/plugins/CollaborativeBuilding/house_plan.json';
        this.stats = "";
        this.Requirement = "";
        this.HOUSE_SIZE = 8; // 8x8x8 space
        this.todo = [];
    }

    init() {
        this.agent.bot.on("chat", async(username, message) =>{
            if(message.indexOf("@") == -1){
                return;
            }
            const atIndex = message.indexOf("@");
            const spaceIndex = message.indexOf(" ", atIndex);
            const tousername = message.slice(atIndex + 1, spaceIndex);
            if(tousername == this.agent.username){
                this.receiveMessage();
            }
        })
    }

    getPluginActions() {
        return [
            {
                name: '!collabBuilding',
                description: 'Collaborative building.',
                params: {
                    'requirement': { type: 'string', description: 'a description of the building requirement.' },
                },
                perform : async (agent, requirement) => {

                    let plan = await agent.plugin.plugins["CollaborativeBuilding"].queryForBuildingPlan(requirement);

                    // check and update the progress of the plan

                    // claim which part the bot is going to build 

                    agent.plugin.plugins["CollaborativeBuilding"].continueBuilding(plan);
                }
            },
        ]
    }


    continueBuilding(plan) {
        // ======= 协作分工部分，暂时跳过 =======
        // TODO: 这里应实现多bot协作分工与任务分配，目前先跳过，后续补全。

        // 直接执行建造计划
        this.executeBuildingPlan();
    }
    
    updatingPlans(){
        const plans1 = JSON.parse(readFileSync(this.FILE_PATH, 'utf8'));
        for(let i = 0; i< plans1.array.length; i++){
            let index = i+1;
            let data = plans1.array[i];
            this.plansInserted += `Number${index + 1}:\n`;
            this.plansInserted += `Coordinate: ${data.coordinate}\n`;
            this.plansInserted += `Description: ${data.description}\n\n`; 
        }
    }
    
    updatingStats(){
        var rst = "";
        rst += `Bot Position: ${this.bot.entity.position}\n`;
        rst += `Gamemode: ${this.bot.game.gameMode} \n`;
        rst += `Minimum y of the world: ${this.bot.game.minY}\n`;
        rst += `Minimum x of the world:${this.bot.game.minX}\n`;
        rst += `Height of the world: ${this.bot.height}\n`;
        return rst;
    }
    
    updatePrompt(){
        this.prompt = `
        You are a intelligent bot existed in the world of Minecraft, 
        and your current task is to build a house by querying for previous plans and continue on it or creating a new plan if there are no surrounding plans already.
        You will be given the format of the response you are required to give in order for me to process it.

        Here is a requirement of this building: 

        ${this.Requirement}

        Here are the surrounding conditions:

        ${this.stats}

        These are the plans containing the location and its corresponding description : ${this.plansInserted}, please determine whether there are plans near the bot(whether there are plans with center near the bot's center. If there is, hasFound is equal to True, if it is not, hasFound is equal to false ), and find the most appropriate one, if there are no surrounding plans, generate a new and long description of this house according to the requirement and the your imagination.


        The output must be only a valid object (no extra text, no explanations, no json at the head). It should contain whether you find a surrounding plan or not, and the description of the plan or new plan. Example format (not actual output):
        

        \`\`\

        {
            "hasFound": true,
            "description": "The house is constructed from a framework of dark Oak Logs, with the walls filled in by rugged Cobblestone and Spruce Planks. A steep, slanted roof made of Spruce Stairs and Dark Oak Planks protects the home from rainfall and snow, with a single stone Chimney hinting at the warmth within."
        }
        
        \`\`\

    `;
    }
    
    async queryForBuildingPlan(requirement) {
        this.stats = this.updatingStats();
        this.updatingPlans();
        this.Requirement = requirement;
        this.updatePrompt();
        let response = await this.agent.prompter.chat_model.sendRequest([], this.prompt);
        // console.log("Prompt: ", this.prompt, "\n");
        console.log("Response: ",response,"\n");
        let data = JSON.parse(response);
        let plan = data.description;
        let curr = {
            coordinate: this.bot.entity.position,
            description: plan
        }
        //如果找到了重复的就不要加
        if(!data.hasFound){
            let new_array = JSON.parse(readFileSync(this.FILE_PATH, 'utf8'));
            new_array.array.push(curr);
            writeFileSync(this.FILE_PATH, JSON.stringify(new_array, null, 2));
        }
        
        // Generate house plan components and fill with blocks
        await this.generateHousePlan(plan);
        
        return plan;
    }
    
    async generateHousePlan(description) {
        // Create house plan file if it doesn't exist
        if (!existsSync(this.HOUSE_PLAN_PATH)) {
            const housePlan = {
                size: this.HOUSE_SIZE,
                components: {
                    foundation: "Foundation for the house",
                    walls: "Walls of the house",
                    roof: "Roof of the house",
                    pillars: "Support pillars",
                    floor: "Floor of the house"
                },
                blocks: [] // 8x8x8 array to store all blocks
            };
            
            // Initialize 8x8x8 array
            for (let y = 0; y < this.HOUSE_SIZE; y++) {
                housePlan.blocks[y] = [];
                for (let z = 0; z < this.HOUSE_SIZE; z++) {
                    housePlan.blocks[y][z] = [];
                    for (let x = 0; x < this.HOUSE_SIZE; x++) {
                        housePlan.blocks[y][z][x] = "air"; // Initialize with air blocks
                    }
                }
            }
            
            writeFileSync(this.HOUSE_PLAN_PATH, JSON.stringify(housePlan, null, 2));
        }
        
        // Generate component list based on description
        const componentPrompt = `
        Based on this house description: "${description}"
        
        Please generate a list of house components that would be needed to build this house.
        The components should include:
        - foundation
        - walls
        - roof
        - pillars (if needed)
        - floor
        
        Also, provide a brief description of each component.
        
        Return only a valid JSON object with the following format (no extra text):
        {
            "foundation": "description of foundation",
            "walls": "description of walls",
            "roof": "description of roof",
            "pillars": "description of pillars",
            "floor": "description of floor"
        }
        `;
        
        let componentResponse = await this.agent.prompter.chat_model.sendRequest([], componentPrompt);
        console.log("Component Response: ", componentResponse, "\n");
        
        try {
            const components = JSON.parse(componentResponse);
            const housePlan = JSON.parse(readFileSync(this.HOUSE_PLAN_PATH, 'utf8'));
            
            // Update components in house plan
            housePlan.components = components;
            writeFileSync(this.HOUSE_PLAN_PATH, JSON.stringify(housePlan, null, 2));
            
            // Ask AI to fill the 3D array with appropriate Minecraft blocks
            await this.fillHousePlanWithBlocks(description, components);
        } catch (error) {
            console.error("Error parsing component response:", error);
        }
    }
    
    async fillHousePlanWithBlocks(description, components) {
        // List of Minecraft blocks the AI can choose from
        const minecraftBlocks = [
            "air", "stone", "granite", "polished_granite", "diorite", "polished_diorite",
            "andesite", "polished_andesite", "grass_block", "dirt", "coarse_dirt",
            "podzol", "cobblestone", "oak_planks", "spruce_planks", "birch_planks",
            "jungle_planks", "acacia_planks", "dark_oak_planks", "mangrove_planks",
            "oak_sapling", "spruce_sapling", "birch_sapling", "jungle_sapling",
            "acacia_sapling", "dark_oak_sapling", "bedrock", "sand", "red_sand",
            "gravel", "coal_ore", "iron_ore", "copper_ore", "gold_ore", "diamond_ore",
            "oak_log", "spruce_log", "birch_log", "jungle_log", "acacia_log",
            "dark_oak_log", "stripped_oak_log", "stripped_spruce_log", "stripped_birch_log",
            "stripped_jungle_log", "stripped_acacia_log", "stripped_dark_oak_log",
            "oak_wood", "spruce_wood", "birch_wood", "jungle_wood", "acacia_wood",
            "dark_oak_wood", "stripped_oak_wood", "stripped_spruce_wood", "stripped_birch_wood",
            "stripped_jungle_wood", "stripped_acacia_wood", "stripped_dark_oak_wood",
            "oak_leaves", "spruce_leaves", "birch_leaves", "jungle_leaves", "acacia_leaves",
            "dark_oak_leaves", "glass", "lapis_ore", "lapis_block", "sandstone",
            "chiseled_sandstone", "cut_sandstone", "white_wool", "orange_wool", "magenta_wool",
            "light_blue_wool", "yellow_wool", "lime_wool", "pink_wool", "gray_wool",
            "light_gray_wool", "cyan_wool", "purple_wool", "blue_wool", "brown_wool",
            "green_wool", "red_wool", "black_wool", "gold_block", "iron_block",
            "bricks", "tnt", "bookshelf", "mossy_cobblestone", "obsidian", "diamond_block",
            "crafting_table", "furnace", "cobblestone_stairs", "oak_stairs", "spruce_stairs",
            "birch_stairs", "jungle_stairs", "acacia_stairs", "dark_oak_stairs",
            "stone_pressure_plate", "oak_pressure_plate", "spruce_pressure_plate",
            "birch_pressure_plate", "jungle_pressure_plate", "acacia_pressure_plate",
            "dark_oak_pressure_plate", "redstone_ore", "snow", "ice", "snow_block",
            "cactus", "clay", "jukebox", "oak_fence", "spruce_fence", "birch_fence",
            "jungle_fence", "acacia_fence", "dark_oak_fence", "pumpkin", "netherrack",
            "soul_sand", "glowstone", "jack_o_lantern", "oak_trapdoor", "spruce_trapdoor",
            "birch_trapdoor", "jungle_trapdoor", "acacia_trapdoor", "dark_oak_trapdoor",
            "stone_bricks", "mossy_stone_bricks", "cracked_stone_bricks", "chiseled_stone_bricks",
            "iron_bars", "glass_pane", "nether_bricks", "nether_brick_fence", "nether_brick_stairs",
            "enchanting_table", "end_stone", "end_stone_bricks", "redstone_lamp",
            "oak_slab", "spruce_slab", "birch_slab", "jungle_slab", "acacia_slab",
            "dark_oak_slab", "stone_slab", "sandstone_slab", "cobblestone_slab",
            "red_sandstone_slab", "quartz_slab", "purpur_slab", "prismarine", "prismarine_bricks",
            "dark_prismarine", "sea_lantern", "hay_block", "terracotta", "coal_block",
            "packed_ice", "red_sandstone", "chiseled_red_sandstone", "cut_red_sandstone",
            "oak_fence_gate", "spruce_fence_gate", "birch_fence_gate", "jungle_fence_gate",
            "acacia_fence_gate", "dark_oak_fence_gate", "spruce_door", "birch_door",
            "jungle_door", "acacia_door", "dark_oak_door", "end_rod", "chorus_plant",
            "chorus_flower", "purpur_block", "purpur_pillar", "end_stone_brick_stairs",
            "dirt_path", "sunflower", "lilac", "rose_bush", "peony", "tall_grass",
            "large_fern", "white_stained_glass", "orange_stained_glass", "magenta_stained_glass",
            "light_blue_stained_glass", "yellow_stained_glass", "lime_stained_glass",
            "pink_stained_glass", "gray_stained_glass", "light_gray_stained_glass",
            "cyan_stained_glass", "purple_stained_glass", "blue_stained_glass",
            "brown_stained_glass", "green_stained_glass", "red_stained_glass",
            "black_stained_glass", "white_stained_glass_pane", "orange_stained_glass_pane",
            "magenta_stained_glass_pane", "light_blue_stained_glass_pane", "yellow_stained_glass_pane",
            "lime_stained_glass_pane", "pink_stained_glass_pane", "gray_stained_glass_pane",
            "light_gray_stained_glass_pane", "cyan_stained_glass_pane", "purple_stained_glass_pane",
            "blue_stained_glass_pane", "brown_stained_glass_pane", "green_stained_glass_pane",
            "red_stained_glass_pane", "black_stained_glass_pane", "prismarine_stairs",
            "prismarine_brick_stairs", "dark_prismarine_stairs", "red_sandstone_stairs",
            "smooth_red_sandstone", "smooth_sandstone", "smooth_quartz", "stone_stairs",
            "smooth_stone", "spruce_sign", "birch_sign", "jungle_sign", "acacia_sign",
            "dark_oak_sign", "spruce_wall_sign", "birch_wall_sign", "jungle_wall_sign",
            "acacia_wall_sign", "dark_oak_wall_sign", "white_bed", "orange_bed",
            "magenta_bed", "light_blue_bed", "yellow_bed", "lime_bed", "pink_bed",
            "gray_bed", "light_gray_bed", "cyan_bed", "purple_bed", "blue_bed",
            "brown_bed", "green_bed", "red_bed", "black_bed", "oak_door", "iron_door"
        ];
        
        const blockFillPrompt = `
        Based on this house description: "${description}"
        And these components: ${JSON.stringify(components)}
        
        Please fill an 8x8x8 3D array with appropriate Minecraft blocks to create this house.
        The array indices are [y][z][x] where:
        - y is the height (0-7)
        - z is the north-south direction (0-7)
        - x is the east-west direction (0-7)
        
        Use only these Minecraft blocks: ${minecraftBlocks.join(", ")}
        
        Return only a valid JSON object with the following format (no extra text):
        {
            "blocks": [
                [
                    ["block_id", "block_id", ...], // 8 blocks for z=0, x=0-7
                    // ... 7 more arrays for z=1-7
                ],
                // ... 7 more arrays for y=1-7
            ]
        }
        
        Make sure to:
        1. Create a proper foundation at y=0
        2. Build walls that connect properly
        3. Add a roof structure
        4. Include appropriate interior features
        5. Use air blocks for empty spaces
        `;
        
        let blockFillResponse = await this.agent.prompter.chat_model.sendRequest([], blockFillPrompt);
        console.log("Block Fill Response: ", blockFillResponse, "\n");
        
        try {
            const blockData = JSON.parse(blockFillResponse);
            const housePlan = JSON.parse(readFileSync(this.HOUSE_PLAN_PATH, 'utf8'));
            
            // Update blocks in house plan
            housePlan.blocks = blockData.blocks;
            writeFileSync(this.HOUSE_PLAN_PATH, JSON.stringify(housePlan, null, 2));
        } catch (error) {
            console.error("Error parsing block fill response:", error);
        }
    }
    
    async executeBuildingPlan() {
        // 读取 house_plan.json blocks调用 skills.placeBlock
        const housePlan = JSON.parse(readFileSync(this.HOUSE_PLAN_PATH, 'utf8'));
        const blocks = housePlan.blocks;
        const bot = this.bot;
        const skillsLib = require('../../agent/library/skills.js');
        this.visualizeHousePlan();//baoliu
        // 原地建造
        const basePos = bot.entity.position;
        // 遍历三维数组，逐层建造
        for (let y = 0; y < blocks.length; y++) {
            for (let z = 0; z < blocks[y].length; z++) {
                for (let x = 0; x < blocks[y][z].length; x++) {
                    const blockType = blocks[y][z][x];
                    if (blockType && blockType !== 'air') {
                        // calcPos
                        const wx = Math.floor(basePos.x) + x;
                        const wy = Math.floor(basePos.y) + y;
                        const wz = Math.floor(basePos.z) + z;
                        try {
                            // move
                            await skillsLib.goToPosition(bot, wx, wy, wz, 2);
                            // place
                            await skillsLib.placeBlock(bot, blockType, wx, wy, wz);
                            // debug:新加一个延时防止过快
                            await skillsLib.wait(bot, 200);
                        } catch (err) {
                            console.log(`Failed to place ${blockType} at (${wx},${wy},${wz}):`, err);
                        }
                    }
                }
            }
        }
        console.log('Building plan execution finished.');
    }
    
    // Method to visualize the plan in the console
    visualizeHousePlan() {
        const housePlan = JSON.parse(readFileSync(this.HOUSE_PLAN_PATH, 'utf8'));
        
        console.log("Visualizing house plan:");
        console.log("House components:", housePlan.components);
        
        // Show a slice of the 3D array at ground level
        console.log("Ground level (Y=0):");
        if (housePlan.blocks && housePlan.blocks.length > 0) {
            for (let z = 0; z < Math.min(8, housePlan.blocks[0].length); z++) {
                let row = "";
                for (let x = 0; x < Math.min(8, housePlan.blocks[0][z].length); x++) {
                    const block = housePlan.blocks[0][z][x];
                    // Show the full block name in the visualization
                    if (block === "air") {
                        row += ". "; // Use dot for air blocks
                    } else {
                        // Truncate long block names for better visualization
                        row += (block.length > 13 ? block.substring(0, 13) + "..." : block) + " ";
                    }
                }
                console.log(row);
            }
        }
    }

    receiveMessage(task){
        if(task == "progressCheck"){
            this.progressCheck();
        }else if(task == "resourceShare"){
            this.resourceShare();
        }else if(task == "helpRequest"){
            this.helpRequest();
        }else if(task == "designChange"){
            this.designChange();
        }
    }

    progressCheck(){

    }

    resourceShare(){

    }

    helpRequest(){

    }

    designChange(){

    }
    
    // extractDataBlock(str){
    //     try {
    //         const startIndex = str.indexOf('{');
    //         const endIndex = str.lastIndexOf('}');
    //         
    //         if (startIndex !== -1 && endIndex !== -1 && endIndex > startIndex) {
    //             const jsonString = str.substring(startIndex, endIndex + 1);
    //             return JSON.parse(jsonString);
    //         } else {
    //             console.error('No complete JSON object found');
    //             return null;
    //         }
    //     } catch (error) {
    //         console.error('Failed to parse JSON:', error);
    //         return null;
    //     }
    // }
    
}